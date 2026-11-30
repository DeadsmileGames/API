import { sanitizeContent } from "../utils/contentHtml.js";
import { AppError } from "../utils/AppError.js";
import {
  listNews,
  findNews,
  listVideos,
  findVideo,
  listDownloads,
  listProducts,
  listGameScreenshots,
  listSoundtrackGames,
} from "../repositories/content.repository.js";
import { findPremiere, getYoutubeDetails, getYoutubeDetailsForVideos, getYoutubeLiveChat, searchSoundtrackPlaylists } from "./youtube.service.js";

export async function getNews(query) {
  return listNews(query);
}

export async function getNewsBySlug(slug) {
  const item = await findNews(slug);
  if (!item) throw new AppError(404, "NEWS_NOT_FOUND");
  return { ...item, body: sanitizeContent(item.body) };
}

export async function getVideos(query, language = "en") {
  return getYoutubeDetailsForVideos(await listVideos(query), language);
}

export async function getVideoById(id, language = "en") {
  const item = await findVideo(id);
  if (!item) throw new AppError(404, "VIDEO_NOT_FOUND");
  return { ...item, youtube: await getYoutubeDetails(item.video_url, language) };
}

export async function getVideoLiveChat(id, language = "en") {
  const item = await findVideo(id);
  if (!item) throw new AppError(404, "VIDEO_NOT_FOUND");
  return getYoutubeLiveChat(item.video_url, language);
}

export async function getPremiere(language = "en") {
  const found = await findPremiere(await listVideos({ limit: 50 }), language);
  if (!found) return { premiere: null };
  const { video, info } = found;
  const localizedThumbnail =
    language === "pt-BR"
      ? video.thumbnail_pt_br
      : language === "es"
        ? video.thumbnail_es
        : video.thumbnail_en;
  return {
    premiere: {
      id: video.id,
      title: info.title || video.title,
      category: video.category,
      video_url: video.video_url,
      thumbnail: localizedThumbnail || info.thumbnail || video.thumbnail,
      description: info.description || "",
      published_at: info.publishedAt || video.published_at,
      state: info.state,
      starts_at: info.startsAt,
      actual_started_at: info.actualStartedAt,
      game_id: video.game_id,
      game_title: video.game_title,
      game_slug: video.game_slug,
      game_cover_image: video.game_cover_image || null,
      screenshots: video.game_id ? await listGameScreenshots(video.game_id) : [],
    },
  };
}

export async function getDownloads() {
  return listDownloads();
}

export async function getProducts() {
  return listProducts();
}export async function getSoundtracks(language = "en") {
  const games = await listSoundtrackGames();
  if (!games.length) return { groups: [], total: 0 };

  const playlists = await searchSoundtrackPlaylists(games, language);
  const groups = new Map();

  for (const playlist of playlists) {
    const game = games.find((candidate) => String(candidate.id) === String(playlist.gameId));
    if (!game) continue;

    if (!groups.has(String(game.id))) {
      groups.set(String(game.id), {
        gameId: game.id,
        title: game.title,
        slug: game.slug,
        coverImage: game.cover_image || game.hero_image || null,
        albumTitle: playlist.title,
        albums: [],
        videos: [],
      });
    }

    const group = groups.get(String(game.id));
    group.albums.push({
      id: playlist.id,
      title: playlist.title,
      description: playlist.description,
      thumbnail: playlist.thumbnail,
      trackCount: playlist.videos.length,
    });
    group.videos.push(...playlist.videos);
  }

  const items = [...groups.values()]
    .map((group) => ({
      ...group,
      videos: group.videos,
    }))
    .sort((a, b) => b.videos.length - a.videos.length || a.title.localeCompare(b.title));

  return {
    groups: items,
    total: items.reduce((count, group) => count + group.videos.length, 0),
  };
}
