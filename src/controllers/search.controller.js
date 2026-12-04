import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/apiResponse.js";
import { performSearch } from "../services/search.service.js";
import { getRestrictedSearchTypes } from "../services/sitePageAccess.service.js";

export const search = asyncHandler(async (req, res) => {
  const excludedTypes = await getRestrictedSearchTypes(req);
  const data = await performSearch({
    ...(req.validatedQuery ?? req.query),
    language: res.locals.locale,
    excludedTypes,
  });
  sendSuccess(res, data);
});
