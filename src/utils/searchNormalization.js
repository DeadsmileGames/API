const MONTH_GROUPS = [
  { canonical: "january", names: ["january", "janeiro", "enero", "janvier", "gennaio", "januar", "januari"] },
  { canonical: "february", names: ["february", "fevereiro", "febrero", "fevrier", "febbraio", "februar", "februari"] },
  { canonical: "march", names: ["march", "marco", "marzo", "mars", "marz", "maart"] },
  { canonical: "april", names: ["april", "abril", "avril", "aprile"] },
  { canonical: "may", names: ["may", "maio", "mayo", "mai", "maggio", "mei"] },
  { canonical: "june", names: ["june", "junho", "junio", "juin", "juni", "giugno"] },
  { canonical: "july", names: ["july", "julho", "julio", "juillet", "juli", "luglio"] },
  { canonical: "august", names: ["august", "agosto", "aout", "agustus", "augustus"] },
  { canonical: "september", names: ["september", "setembro", "septiembre", "septembre"] },
  { canonical: "october", names: ["october", "outubro", "octubre", "octobre", "oktober", "ottobre"] },
  { canonical: "november", names: ["november", "novembro", "noviembre", "novembre"] },
  { canonical: "december", names: ["december", "dezembro", "diciembre", "decembre", "dezember"] },
];

const MONTH_LOOKUP = new Map(MONTH_GROUPS.flatMap(({ canonical, names }) => names.map((name) => [name, canonical])));
const DATE_CONNECTORS = new Set(["a", "a las", "da", "das", "de", "del", "den", "der", "des", "do", "dos", "du", "el", "en", "la", "las", "le", "les", "of", "on", "the", "to", "y"]);
const MAX_SEARCH_TERMS = 10;

const SEARCH_SYNONYMS = {
  en: {
    freeware: "free", freebies: "free", "free-to-play": "free", upcoming: "announced", "coming-soon": "announced",
    terror: "horror", tiro: "shot", disparo: "shot", cachorro: "dog", perro: "dog",
    assista: "watch", assistir: "watch", assistindo: "watch", mira: "watch", mirar: "watch",
    released: "released", launch: "released", launches: "released", "release-date": "released",
    pc: "windows", computer: "windows", mac: "macos", "mac-os": "macos",
    horror: "horror", scary: "horror", scarygames: "horror",
    adventure: "adventure", racing: "racing", racer: "racing", shooters: "shooter", fps: "shooter",
    platformers: "platformer", strategy: "strategy", simulation: "simulation", sports: "sports",
    soundtrack: "soundtrack", soundtracks: "soundtracks", music: "soundtrack",
    trailer: "trailer", trailers: "trailers", video: "videos", videos: "videos",
    article: "article", articles: "articles", news: "news",
  },
  "pt-BR": {
    jogo: "game", jogos: "games", video: "videos", videos: "videos", noticia: "news", noticias: "news", artigo: "article", artigos: "articles",
    trailer: "trailer", trailers: "trailers", musica: "soundtrack", trilha: "soundtrack", sonoras: "soundtracks",
    gratis: "free", gratuito: "free", gratuita: "free", gratuitos: "free", gratuitas: "free", freeware: "free", pago: "paid", paga: "paid", pagos: "paid", pagas: "paid",
    terror: "horror", assustador: "horror", assustadores: "horror", acao: "action", aventura: "adventure", corrida: "racing", corridas: "racing",
    estrategia: "strategy", simulacao: "simulation", esporte: "sports", esportes: "sports", plataforma: "platformer", plataformas: "platformer",
    lancamento: "released", lancamentos: "released", lancado: "released", lancada: "released", lancados: "released", lancadas: "released",
    desenvolvimento: "in_development", anunciado: "announced", anunciada: "announced", anunciados: "announced", anunciadas: "announced",
    pc: "windows", computador: "windows", mac: "macos", linux: "linux",
    tiro: "shot", disparo: "shot", cachorro: "dog", cao: "dog", caes: "dogs", perro: "dog",
    assista: "watch", assistir: "watch", assistindo: "watch", veja: "watch", ver: "watch",
  },
  es: {
    juego: "game", juegos: "games", video: "videos", videos: "videos", noticia: "news", noticias: "news", articulo: "article", articulos: "articles",
    avance: "trailer", avances: "trailers", musica: "soundtrack", banda: "soundtrack", bandas: "soundtracks",
    gratis: "free", gratuito: "free", gratuita: "free", gratuitos: "free", gratuitas: "free", pago: "paid", paga: "paid", pagos: "paid", pagas: "paid",
    terror: "horror", miedo: "horror", accion: "action", aventura: "adventure", carreras: "racing", carrera: "racing",
    estrategia: "strategy", simulacion: "simulation", deportes: "sports", deporte: "sports", plataformas: "platformer",
    lanzamiento: "released", lanzamientos: "released", lanzado: "released", lanzada: "released",
    desarrollo: "in_development", anunciado: "announced", anunciada: "announced", anunciados: "announced", anunciadas: "announced",
    pc: "windows", ordenador: "windows", computadora: "windows", mac: "macos", linux: "linux",
    tiro: "shot", disparo: "shot", perro: "dog", perros: "dogs", cachorro: "dog",
    mira: "watch", mirar: "watch", mire: "watch", miren: "watch", vea: "watch", vean: "watch", viendo: "watch", ver: "watch",
  },
};

const PHRASE_SYNONYMS = {
  en: [
    ["free to play", "free"], ["free to download", "free"], ["free of charge", "free"],
    ["coming soon", "announced"], ["in development", "in_development"], ["already released", "released"], ["out now", "released"],
    ["release date", "released"], ["release dates", "released"],
  ],
  "pt-BR": [
    ["em desenvolvimento", "in_development"], ["em breve", "announced"], ["de graca", "free"], ["gratuito para jogar", "free"],
    ["data de lancamento", "released"], ["data do lancamento", "released"], ["ja lancado", "released"], ["ja lancada", "released"],
    ["trilha sonora", "soundtrack"], ["trilhas sonoras", "soundtracks"], ["para computador", "windows"],
  ],
  es: [
    ["en desarrollo", "in_development"], ["proximamente", "announced"], ["muy pronto", "announced"], ["gratis para jugar", "free"],
    ["de forma gratuita", "free"], ["fecha de lanzamiento", "released"], ["ya disponible", "released"], ["ya lanzado", "released"],
    ["banda sonora", "soundtrack"], ["bandas sonoras", "soundtracks"], ["para ordenador", "windows"],
  ],
};

const STOPWORDS = {
  en: new Set(["a", "an", "and", "are", "as", "at", "be", "best", "can", "find", "for", "from", "give", "help", "how", "i", "in", "is", "it", "me", "of", "on", "please", "show", "some", "the", "to", "want", "what", "where", "which", "with", "you", "your", "now", "latest", "recent"]),
  "pt-BR": new Set(["a", "as", "ao", "aos", "aquela", "aquele", "aqueles", "aquilo", "com", "como", "da", "das", "de", "dela", "delas", "dele", "deles", "do", "dos", "e", "em", "essa", "esse", "esta", "este", "eu", "favor", "me", "meu", "minha", "na", "nas", "no", "nos", "o", "os", "onde", "para", "pela", "pelas", "pelo", "pelos", "por", "qual", "quais", "que", "quero", "procuro", "procura", "buscar", "busca", "pesquisar", "pesquisa", "encontre", "encontrar", "mostra", "mostrar", "mostre", "um", "uma", "uns", "umas", "voce", "voces", "agora", "recentes", "ultimos", "ultimas"]),
  es: new Set(["a", "al", "algo", "como", "con", "cuando", "de", "del", "desde", "donde", "el", "ella", "ellas", "ellos", "en", "es", "esta", "este", "favor", "hasta", "la", "las", "le", "les", "lo", "los", "me", "mi", "mis", "muy", "para", "por", "que", "quiero", "busco", "buscar", "encuentra", "encontrar", "muestra", "mostrar", "un", "una", "unos", "unas", "y", "ya", "ahora", "recientes", "ultimos", "ultimas"]),
};

export const SEARCH_MONTHS = MONTH_GROUPS.map(({ canonical, names }) => ({
  canonical,
  names: [...new Set(names.map(normalizeSearchText))],
}));

export function normalizeSearchText(value) {
  return String(value || "")
    .toLocaleLowerCase("pt-BR")
    .replace(/[\u2019\u0027]s\b/gu, " ")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\function applyPhraseSynonyms(normalized, language) {
  const phrases = [...(PHRASE_SYNONYMS[language] || [])].sort((a, b) => b[0].length - a[0].length);
  return phrases.reduce((value, [phrase, replacement]) => value.replaceAll(phrase, replacement), normalized);
}");
}

function applyPhraseSynonyms(normalized, language) {
  const phrases = [...(PHRASE_SYNONYMS[language] || [])].sort((a, b) => b[0].length - a[0].length);
  return phrases.reduce((value, [phrase, replacement]) => {
    const pattern = new RegExp(`\\b${escapeRegExp(phrase)}\\b`, "g");
    return value.replace(pattern, replacement);
  }, normalized);
}

export function normalizeSearchQuery(value, language = "en") {
  const sourceLanguage = Object.hasOwn(SEARCH_SYNONYMS, language) ? language : "en";
  const normalized = applyPhraseSynonyms(normalizeSearchText(value), sourceLanguage);
  const rawTokens = normalized.split(" ").filter(Boolean);
  const hasMonth = rawTokens.some((token) => MONTH_LOOKUP.has(token));
  const hasDay = rawTokens.some((token) => /^\d{1,2}(?:st|nd|rd|th)?$/iu.test(token));
  const isDateQuery = hasMonth && hasDay;
  const synonyms = SEARCH_SYNONYMS[sourceLanguage] || SEARCH_SYNONYMS.en;
  const stopwords = STOPWORDS[sourceLanguage] || STOPWORDS.en;

  const tokens = rawTokens
    .filter((token) => !isDateQuery || !DATE_CONNECTORS.has(token))
    .filter((token) => !stopwords.has(token))
    .map((token) => {
      const withoutOrdinal = token.replace(/^(\d{1,2})(?:st|nd|rd|th)$/iu, "$1");
      if (isDateQuery) return MONTH_LOOKUP.get(withoutOrdinal) || withoutOrdinal;
      return MONTH_LOOKUP.get(withoutOrdinal) || synonyms[withoutOrdinal] || withoutOrdinal;
    });

  const uniqueTokens = [...new Set(tokens)].slice(0, MAX_SEARCH_TERMS);
  if (!uniqueTokens.length) return { normalizedQuery: "", terms: [] };
  if (!isDateQuery) {
    return { normalizedQuery: uniqueTokens.join(" "), terms: uniqueTokens };
  }

  const monthTokens = uniqueTokens.filter((token) => MONTH_GROUPS.some((month) => month.canonical === token));
  const otherTokens = uniqueTokens.filter((token) => !monthTokens.includes(token));
  const orderedTerms = [...monthTokens, ...otherTokens];
  return { normalizedQuery: orderedTerms.join(" "), terms: orderedTerms };
}