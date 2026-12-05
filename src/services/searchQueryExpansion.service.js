import { normalizeSearchQuery, normalizeSearchText, SEARCH_MONTHS } from "../utils/searchNormalization.js";

const PORTUGUESE_MARKERS = /[ãõç]|\b(?:janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|jogo|jogos|gratis|gratuito|gratuita|terror|acao|aventura|corrida|estrategia|simulacao|noticia|noticias|artigo|artigos|trilha|musica|lancamento|lancamentos|jogabilidade|computador|biblioteca|novidades|cachorro|cachorros|cao|caes|assista|assistir|assista|breve)\b/iu;
const SPANISH_MARKERS = /[ñ¿¡]|\b(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre|juego|juegos|gratis|gratuito|gratuita|terror|accion|aventura|carreras|estrategia|simulacion|noticia|noticias|articulo|articulos|banda|sonora|lanzamiento|jugabilidad|ordenador|pantalla|novedades|perro|perros|disparo|assista|mira|mirar|proximamente|desarrollo)\b/iu;

const CANONICAL_TERMS = new Set(["game", "games", "video", "videos", "news", "article", "articles", "trailer", "trailers", "soundtrack", "soundtracks", "music", "free", "paid", "windows", "macos", "linux", "released", "announced", "in_development", "horror", "action", "adventure", "racing", "strategy", "simulation", "sports", "platformer", "shooter", "dog", "dogs", "shot", "watch"]);

function detectQueryLanguage(value, fallbackLanguage) {
  const normalized = normalizeSearchText(value);
  const portugueseMatches = (normalized.match(new RegExp(PORTUGUESE_MARKERS.source, "giu")) || []).length;
  const spanishMatches = (normalized.match(new RegExp(SPANISH_MARKERS.source, "giu")) || []).length;

  if (portugueseMatches > spanishMatches) return "pt-BR";
  if (spanishMatches > portugueseMatches) return "es";
  return ["en", "pt-BR", "es"].includes(fallbackLanguage) ? fallbackLanguage : "en";
}

/**
 * Expands natural-language searches using local, reviewed vocabulary only.
 * Search text is never sent to a third-party translation provider.
 */
export async function expandSearchQueries(query, language = "en") {
  const original = String(query || "").trim().slice(0, 80);
  if (!original) return [];

  const queryLanguage = detectQueryLanguage(original, language);
  const normalized = normalizeSearchQuery(original, queryLanguage);
  if (!normalized.terms.length || !normalized.normalizedQuery) return [];


  const hasCanonicalTerm = normalized.terms.some((term) => CANONICAL_TERMS.has(term));
  const hasCanonicalMonth = SEARCH_MONTHS.some(({ canonical }) => normalized.terms.includes(canonical));
  const resultLanguage = hasCanonicalTerm || hasCanonicalMonth ? "en" : queryLanguage;
  return [{ query: normalized.normalizedQuery, language: resultLanguage }];
}