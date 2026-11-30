import { env } from "../config/env.js";
import { AppError } from "../utils/AppError.js";
import { youtubeVideoId } from "../utils/youtube.js";

const CACHE_MS = 15_000;
const LIVE_CHAT_MAX_MESSAGES = 80;
const LIVE_CHAT_MIN_POLL_MS = 5_000;
const LIVE_CHAT_DEFAULT_POLL_MS = 15_000;
const liveChatCache = new Map();
const PREMIERE_WINDOW_MS = 24 * 60 * 60 * 1000;
const PREMIERE_START_GRACE_MS = 10 * 60 * 1000;
const MAX_DETAILS_CACHE_ENTRIES = 1_000;
const cache = new Map();
const detailsRequests = new Map();

function toDetails(item) {
  const snippet = item.snippet || {};
  const localized = snippet.localized || {};
  const live = item.liveStreamingDetails || {};
  const thumbnails = snippet.thumbnails || {};
  return {
    title: localized.title || snippet.title || "",
    channelId: snippet.channelId || null,
    description: localized.description ?? snippet.description ?? "",
    defaultLanguage: snippet.defaultLanguage || null,
    defaultAudioLanguage: snippet.defaultAudioLanguage || null,
    publishedAt: snippet.publishedAt || null,
    thumbnail:
      thumbnails.maxres?.url ||
      thumbnails.standard?.url ||
      thumbnails.high?.url ||
      thumbnails.medium?.url ||
      thumbnails.default?.url ||
      null,
    state: snippet.liveBroadcastContent || "none",
    startsAt: live.scheduledStartTime || live.actualStartTime || null,
    actualStartedAt: live.actualStartTime || null,
    actualEndedAt: live.actualEndTime || null,
    activeLiveChatId: live.activeLiveChatId || null,
  };
}

function normalizeLanguage(language) {
  return ["pt-BR", "es", "en"].includes(language) ? language : "en";
}

async function fetchDetails(ids, language = "en", { force = false } = {}) {
  const locale = normalizeLanguage(language);
  const uniqueIds = [...new Set(ids.filter(Boolean))].slice(0, 50);
  if (!env.youtubeApiKey || !uniqueIds.length) return new Map();
  const cacheKey = (id) => `${locale}:${id}`;
  const now = Date.now();
  const missing = uniqueIds.filter((id) => force || !(cache.get(cacheKey(id))?.expires > now));

  if (missing.length) {
    const requestKey = `${locale}:${[...missing].sort().join(",")}`;
    let pending = detailsRequests.get(requestKey);

    if (!pending) {
      pending = (async () => {
        const entries = new Map(missing.map((id) => [id, null]));
        try {
          const params = new URLSearchParams({
            part: "snippet,liveStreamingDetails",
            id: missing.join(","),
            hl: locale,
            key: env.youtubeApiKey,
          });
          const response = await fetch(`https://www.googleapis.com/youtube/v3/videos?${params}`, {
            signal: AbortSignal.timeout(8_000),
          });
          if (response.ok) {
            for (const item of (await response.json()).items || []) {
              entries.set(item.id, toDetails(item));
            }
          }
        } catch {}
        return entries;
      })();
      detailsRequests.set(requestKey, pending);
    }

    let entries;
    try {
      entries = await pending;
    } finally {
      if (detailsRequests.get(requestKey) === pending) detailsRequests.delete(requestKey);
    }

    const expires = Date.now() + CACHE_MS;
    for (const [id, value] of entries) {
      if (!cache.has(cacheKey(id)) && cache.size >= MAX_DETAILS_CACHE_ENTRIES) {
        for (const [key, cached] of cache) {
          if (cached.expires <= Date.now()) cache.delete(key);
          if (cache.size < MAX_DETAILS_CACHE_ENTRIES) break;
        }
        while (cache.size >= MAX_DETAILS_CACHE_ENTRIES) {
          cache.delete(cache.keys().next().value);
        }
      }
      cache.set(cacheKey(id), { expires, value });
    }
  }

  return new Map(uniqueIds.map((id) => [id, cache.get(cacheKey(id))?.value ?? null]));
}

export async function getYoutubeDetails(videoUrl, language = "en") {
  const id = youtubeVideoId(videoUrl);
  return id ? (await fetchDetails([id], language)).get(id) ?? null : null;
}

function chatPayload(entry) {
  return {
    state: entry.state || "none",
    available: Boolean(entry.available),
    messages: Array.isArray(entry.messages) ? entry.messages : [],
    pollingIntervalMillis: entry.pollingIntervalMillis || LIVE_CHAT_DEFAULT_POLL_MS,
    updatedAt: entry.updatedAt || null,
    messageCode: entry.messageCode || null,
  };
}

function normalizeLiveChatMessage(item) {
  const snippet = item?.snippet || {};
  const author = item?.authorDetails || {};
  const rawMessage =
    snippet.displayMessage ||
    snippet.textMessageDetails?.messageText ||
    snippet.superChatDetails?.userComment ||
    "";
  const message = String(rawMessage).slice(0, 800).trim();
  if (!message) return null;
  const rawPhoto = typeof author.profileImageUrl === "string" ? author.profileImageUrl : "";
  const authorPhoto =
    /^https:\/\/(?:yt3[.]ggpht[.]com|yt3[.]googleusercontent[.]com|lh3[.]googleusercontent[.]com)\//i.test(rawPhoto)
      ? rawPhoto
      : null;
  return {
    id: String(item?.id || ""),
    authorName: String(author.displayName || "YouTube user").slice(0, 100),
    authorPhoto,
    message,
    publishedAt: snippet.publishedAt || null,
    type: String(snippet.type || "textMessageEvent").slice(0, 50),
  };
}

function storeLiveChatCache(videoId, entry) {
  if (liveChatCache.size >= 128 && !liveChatCache.has(videoId)) {
    liveChatCache.delete(liveChatCache.keys().next().value);
  }
  liveChatCache.set(videoId, entry);
}

export async function getYoutubeLiveChat(videoUrl, language = "en") {
  const videoId = youtubeVideoId(videoUrl);
  if (!videoId) {
    return { state: "none", available: false, messages: [], pollingIntervalMillis: 30_000 };
  }
  if (!env.youtubeApiKey) {
    return {
      state: "unavailable",
      available: false,
      messages: [],
      pollingIntervalMillis: 30_000,
      messageCode: "YOUTUBE_API_UNAVAILABLE",
    };
  }

  const now = Date.now();
  let entry = liveChatCache.get(videoId);
  if (entry && entry.nextPollAt > now) return chatPayload(entry);

  if (!entry?.liveChatId || entry.state !== "live") {
    const details = (await fetchDetails([videoId], language, { force: true })).get(videoId);
    const state = details?.state || "none";
    const liveChatId = details?.activeLiveChatId || null;
    if (!["live", "upcoming"].includes(state) || !liveChatId) {
      const delay = state === "upcoming" ? LIVE_CHAT_DEFAULT_POLL_MS : 30_000;
      entry = {
        state,
        liveChatId: null,
        available: false,
        messages: entry?.messages || [],
        pollingIntervalMillis: delay,
        nextPollAt: Date.now() + delay,
        updatedAt: new Date().toISOString(),
      };
      storeLiveChatCache(videoId, entry);
      return chatPayload(entry);
    }
    if (entry?.liveChatId !== liveChatId) {
      entry = { messages: [], nextPageToken: null };
    }
    entry = {
      ...entry,
      state: "live",
      liveChatId,
      available: false,
      pollingIntervalMillis: LIVE_CHAT_DEFAULT_POLL_MS,
      nextPollAt: 0,
    };
  }

  try {
    const params = new URLSearchParams({
      liveChatId: entry.liveChatId,
      part: "snippet,authorDetails",
      maxResults: "200",
      key: env.youtubeApiKey,
    });
    if (entry.nextPageToken) params.set("pageToken", entry.nextPageToken);
    const response = await fetch(
      `https://www.googleapis.com/youtube/v3/liveChat/messages?${params}`,
      { signal: AbortSignal.timeout(8_000) },
    );
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(String(data?.error?.errors?.[0]?.reason || "YOUTUBE_CHAT_UNAVAILABLE"));

    const incoming = (Array.isArray(data.items) ? data.items : [])
      .map(normalizeLiveChatMessage)
      .filter(Boolean);
    const combined = new Map((entry.messages || []).map((message) => [message.id, message]));
    incoming.forEach((message) => combined.set(message.id, message));
    const messages = [...combined.values()].slice(-LIVE_CHAT_MAX_MESSAGES);
    const requestedDelay = Number(data.pollingIntervalMillis);
    const delay = Math.min(
      30_000,
      Math.max(LIVE_CHAT_MIN_POLL_MS, Number.isFinite(requestedDelay) ? requestedDelay : LIVE_CHAT_DEFAULT_POLL_MS),
    );
    entry = {
      ...entry,
      state: data.offlineAt ? "completed" : "live",
      available: !data.offlineAt,
      messages,
      nextPageToken: data.nextPageToken || entry.nextPageToken || null,
      pollingIntervalMillis: delay,
      nextPollAt: Date.now() + delay,
      updatedAt: new Date().toISOString(),
      messageCode: data.offlineAt ? "YOUTUBE_CHAT_ENDED" : null,
    };
  } catch {
    const delay = 15_000;
    entry = {
      ...entry,
      state: entry.state || "live",
      available: Boolean(entry.messages?.length),
      pollingIntervalMillis: delay,
      nextPollAt: Date.now() + delay,
      updatedAt: new Date().toISOString(),
      messageCode: "YOUTUBE_CHAT_UNAVAILABLE",
    };
  }

  storeLiveChatCache(videoId, entry);
  return chatPayload(entry);
}

export async function getYoutubeDetailsForVideos(videos, language = "en") {
  const ids = videos.map((video) => youtubeVideoId(video.video_url));
  const details = await fetchDetails(ids, language);
  return videos.map((video, index) => ({
    ...video,
    youtube: ids[index] ? details.get(ids[index]) ?? null : null,
  }));
}

export async function findPremiere(videos, language = "en") {
  const ids = videos.map((video) => youtubeVideoId(video.video_url));
  const details = await fetchDetails(ids, language);
  const now = Date.now();
  return (
    videos
      .map((video, index) => ({ video, info: details.get(ids[index]) }))
      .filter(({ info }) => {
        if (!info?.startsAt || !Number.isFinite(Date.parse(info.startsAt))) return false;
        const scheduled = Date.parse(info.startsAt);
        if (info.state === "upcoming") {
          const difference = scheduled - now;
          return difference <= PREMIERE_WINDOW_MS && difference >= -PREMIERE_START_GRACE_MS;
        }
        if (info.state === "live") {
          const started = Date.parse(info.actualStartedAt || info.startsAt);
          return Number.isFinite(started) && now >= started && now - started <= PREMIERE_WINDOW_MS;
        }
        return false;
      })
      .sort((a, b) => Date.parse(a.info.startsAt) - Date.parse(b.info.startsAt))[0] || null
  );
}


const SOUNDTRACK_CACHE_MS = 20 * 60 * 1000;
const soundtrackCache = new Map();
const OFFICIAL_SOUNDTRACK_CHANNEL_ID = "UCXOFvh5KY2lvou7C3Z6pKlg";

function normalizePlaylistMatch(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

async function fetchPlaylistItems(playlistId) {
  const videos = [];
  let pageToken = "";

  do {
    const params = new URLSearchParams({
      part: "snippet,contentDetails",
      playlistId,
      maxResults: "50",
      key: env.youtubeApiKey,
    });
    if (pageToken) params.set("pageToken", pageToken);

    const response = await fetch(
      \`https://www.googleapis.com/youtube/v3/playlistItems?\${params}\`,
      { signal: AbortSignal.timeout(8_000) },
    );
    if (!response.ok) throw new AppError(503, "YOUTUBE_UNAVAILABLE");

    const data = await response.json();
    for (const item of Array.isArray(data?.items) ? data.items : []) {
      const snippet = item?.snippet || {};
      const id = item?.contentDetails?.videoId || snippet.resourceId?.videoId;
      if (!id || ["Private video", "Deleted video"].includes(snippet.title)) continue;
      const thumbnails = snippet.thumbnails || {};
      videos.push({
        id,
        playlistId,
        title: typeof snippet.title === "string" ? snippet.title : "",
        description: typeof snippet.description === "string" ? snippet.description : "",
        channelId: snippet.videoOwnerChannelId || snippet.channelId || OFFICIAL_SOUNDTRACK_CHANNEL_ID,
        channelTitle: snippet.videoOwnerChannelTitle || snippet.channelTitle || "",
        publishedAt: snippet.publishedAt || null,
        thumbnail:
          thumbnails.maxres?.url ||
          thumbnails.standard?.url ||
          thumbnails.high?.url ||
          thumbnails.medium?.url ||
          thumbnails.default?.url ||
          null,
        watchUrl: \`https://www.youtube.com/watch?v=\${encodeURIComponent(id)}\`,
        state: "none",
        startsAt: null,
        actualStartedAt: null,
      });
    }
    pageToken = data?.nextPageToken || "";
  } while (pageToken);

  return videos;
}

export async function searchSoundtrackPlaylists(games, language = "en") {
  const locale = normalizeLanguage(language);
  const gameKey = (Array.isArray(games) ? games : [])
    .map((game) => \`\${game.id}:\${game.title}\`)
    .sort()
    .join("|");
  const cacheKey = \`\${locale}:\${gameKey}\`;
  const cached = soundtrackCache.get(cacheKey);
  if (cached && cached.expires > Date.now()) return cached.playlists;

  if (!env.youtubeApiKey || !Array.isArray(games) || !games.length) {
    soundtrackCache.set(cacheKey, { expires: Date.now() + SOUNDTRACK_CACHE_MS, playlists: [] });
    return [];
  }

  const playlists = [];
  const seenPlaylistIds = new Set();

  try {
    for (const game of games) {
      const gameTitle = normalizePlaylistMatch(game.title);
      if (!gameTitle) continue;

      let pageToken = "";
      do {
        const params = new URLSearchParams({
          part: "snippet",
          q: game.title,
          type: "playlist",
          channelId: OFFICIAL_SOUNDTRACK_CHANNEL_ID,
          maxResults: "50",
          order: "relevance",
          hl: locale,
          relevanceLanguage: locale === "pt-BR" ? "pt" : locale,
          key: env.youtubeApiKey,
        });
        if (pageToken) params.set("pageToken", pageToken);

        const response = await fetch(
          \`https://www.googleapis.com/youtube/v3/search?\${params}\`,
          { signal: AbortSignal.timeout(8_000) },
        );
        if (!response.ok) throw new AppError(503, "YOUTUBE_UNAVAILABLE");

        const data = await response.json();
        for (const item of Array.isArray(data?.items) ? data.items : []) {
          const snippet = item?.snippet || {};
          const playlistId = item?.id?.playlistId;
          const normalizedTitle = normalizePlaylistMatch(snippet.title);
          const titleMatchesGame =
            normalizedTitle === gameTitle || \` \${normalizedTitle} \`.includes(\` \${gameTitle} \`);
          if (
            !playlistId ||
            seenPlaylistIds.has(playlistId) ||
            snippet.channelId !== OFFICIAL_SOUNDTRACK_CHANNEL_ID ||
            !titleMatchesGame
          ) continue;

          seenPlaylistIds.add(playlistId);
          const videos = await fetchPlaylistItems(playlistId);
          if (!videos.length) continue;

          const thumbnails = snippet.thumbnails || {};
          playlists.push({
            id: playlistId,
            title: typeof snippet.title === "string" ? snippet.title : game.title,
            description: typeof snippet.description === "string" ? snippet.description : "",
            gameId: game.id,
            thumbnail:
              thumbnails.maxres?.url ||
              thumbnails.standard?.url ||
              thumbnails.high?.url ||
              thumbnails.medium?.url ||
              thumbnails.default?.url ||
              null,
            videos,
          });
        }
        pageToken = data?.nextPageToken || "";
      } while (pageToken);
    }
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(503, "YOUTUBE_UNAVAILABLE");
  }

  soundtrackCache.set(cacheKey, {
    expires: Date.now() + SOUNDTRACK_CACHE_MS,
    playlists,
  });
  return playlists;
}
