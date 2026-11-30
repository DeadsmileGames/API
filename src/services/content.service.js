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

export async function getSoundtracks(language = "en") {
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
    .sort((a, b) => b.videos.length - a.videos.length || a.title.localeCompare(b.title));

  return {
    groups: items,
    total: items.reduce((count, group) => count + group.videos.length, 0),
  };
}
