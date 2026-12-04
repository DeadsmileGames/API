import { normalizeSearchQuery } from "../utils/searchNormalization.js";

const PHRASE_EQUIVALENTS = Object.freeze({
  en: [
    [ /^(?:games?|videogames?|game library|our games)$/u, "games" ],
    [ /^(?:trailers?|videos?|watch(?: the)? videos?|watch videos?|show me videos?)$/u, "watch" ],
    [ /^(?:news|newswire|articles?|studio news|latest news)$/u, "news" ],
    [ /^(?:soundtracks?|music|game music|original soundtrack)$/u, "soundtrack" ],
    [ /^(?:careers?|jobs?|job openings?)$/u, "careers" ],
    [ /^(?:what(?:'s| is) new|release notes|changelog|updates?)$/u, "whatsnew" ],
    [ /^(?:support|help|contact)$/u, "support" ],
  ],
  "pt-BR": [
    [ /^(?:jogos?|biblioteca de jogos|nossos jogos)$/u, "games" ],
    [ /^(?:trailers?|videos?|assista|assistir|veja videos?|ver videos?|assista aos videos?)$/u, "watch" ],
    [ /^(?:noticias?|novidades do estudio|ultimas noticias?)$/u, "news" ],
    [ /^(?:trilhas? sonoras?|trilha sonora|musicas?|banda sonora)$/u, "soundtrack" ],
    [ /^(?:carreiras?|vagas?|vagas de emprego)$/u, "careers" ],
    [ /^(?:novidades|o que ha de novo|notas de versao|atualizacoes?)$/u, "whatsnew" ],
    [ /^(?:suporte|ajuda|contato)$/u, "support" ],
  ],
  es: [
    [ /^(?:juegos?|biblioteca de juegos|nuestros juegos)$/u, "games" ],
    [ /^(?:trailers?|videos?|ver videos?|mira los videos?|ver el video)$/u, "watch" ],
    [ /^(?:noticias?|novedades del estudio|ultimas noticias?)$/u, "news" ],
    [ /^(?:bandas? sonoras?|banda sonora|musica|musicas)$/u, "soundtrack" ],
    [ /^(?:carreras?|empleos?|ofertas de empleo)$/u, "careers" ],
    [ /^(?:novedades|que hay de nuevo|notas de version|actualizaciones?)$/u, "whatsnew" ],
    [ /^(?:soporte|ayuda|contacto)$/u, "support" ],
  ],
});

const TOKEN_EQUIVALENTS = Object.freeze({
  en: {
    game: "game", games: "games", videogame: "game", videogames: "games",
    trailer: "trailer", trailers: "trailers", video: "videos", videos: "videos", watch: "watch",
    news: "news", article: "article", articles: "articles", soundtrack: "soundtrack", soundtracks: "soundtracks",
    job: "career", jobs: "careers", career: "career", careers: "careers",
    update: "whatsnew", updates: "whatsnew", release: "release", releases: "releases",
  },
  "pt-BR": {
    jogo: "game", jogos: "games", jogabilidade: "gameplay", videogame: "game", videogames: "games",
    trailer: "trailer", trailers: "trailers", video: "videos", videos: "videos", assistir: "watch", assista: "watch",
    noticia: "news", noticias: "news", artigo: "article", artigos: "articles",
    trilha: "soundtrack", trilhas: "soundtracks", sonora: "soundtrack", sonoras: "soundtracks", musica: "music", musicas: "music",
    vaga: "career", vagas: "careers", carreira: "career", carreiras: "careers",
    novidade: "whatsnew", novidades: "whatsnew", atualizacao: "whatsnew", atualizacoes: "whatsnew",
    lancamento: "release", lancamentos: "releases", ajuda: "support",
  },
  es: {
    juego: "game", juegos: "games", jugabilidad: "gameplay", videojuego: "game", videojuegos: "games",
    trailer: "trailer", trailers: "trailers", video: "videos", videos: "videos", ver: "watch", mira: "watch",
    noticia: "news", noticias: "news", articulo: "article", articulos: "articles",
    banda: "soundtrack", bandas: "soundtracks", sonora: "soundtrack", sonoras: "soundtracks", musica: "music", musicas: "music",
    empleo: "career", empleos: "careers", carrera: "career", carreras: "careers",
    novedad: "whatsnew", novedades: "whatsnew", actualizacion: "whatsnew", actualizaciones: "whatsnew",
    lanzamiento: "release", lanzamientos: "releases", ayuda: "support",
  },
});

function normalizePhrase(value) {
  return String(value || "")
    .toLocaleLowerCase("pt-BR")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[’']/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/gu, " ");
}

function canonicalPhrase(value, language) {
  const normalized = normalizePhrase(value);
  const aliases = PHRASE_EQUIVALENTS[language] || PHRASE_EQUIVALENTS.en;
  for (const [pattern, canonical] of aliases) {
    if (pattern.test(normalized)) return canonical;
  }
  return null;
}

export async function expandSearchQueries(query, language = "en") {
  const original = String(query || "").trim().slice(0, 80);
  if (!original) return [];

  const canonical = canonicalPhrase(original, language);
  if (canonical) return [{ query: canonical, language: "en" }];

  const normalized = normalizeSearchQuery(original, language);
  const synonyms = TOKEN_EQUIVALENTS[language] || {};
  const translated = normalized.terms.map((term) => synonyms[term] || term);
  const englishTerms = [...new Set(translated)];
  const englishQuery = englishTerms.join(" ");
  const variants = [];
  if (englishQuery) variants.push({ query: englishQuery, language: "en" });
  variants.push({ query: original, language });
  return variants;
}

export function clearSearchTranslationCache() {}
