import { Router } from "express";
import { validate } from "../middleware/validate.js";
import { sitePageKeySchema } from "../validators/site-pages.validators.js";
import { publicPageAccess } from "../services/sitePageAccess.service.js";

export const sitePagesRouter = Router();
sitePagesRouter.get("/access/:pageKey", validate(sitePageKeySchema, "params"), publicPageAccess);
