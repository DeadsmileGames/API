import { toClientResult } from "../utils/clientSearchResult.js";
import { searchSite } from "../repositories/search.repository.js";
import { expandSearchQueries } from "./searchTranslation.service.js";

export async function performSearch({ q, page, limit, language = "en" }) {
  const queryVariants = await expandSearchQueries(q, language);
  const { items, total } = await searchSite({
    q,
    queryVariants,
    page,
    limit,
    language,
  });
  return {
    items: items.map(toClientResult),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}
