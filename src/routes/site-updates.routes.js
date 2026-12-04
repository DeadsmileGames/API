import { Router } from "express";
import { validate } from "../middleware/validate.js";
import { siteReleaseVersionSchema } from "../validators/site-pages.validators.js";
import * as controller from "../controllers/site-updates.controller.js";

export const siteUpdatesRouter = Router();
siteUpdatesRouter.get("/", controller.listPublic);
siteUpdatesRouter.get("/release/:version", validate(siteReleaseVersionSchema, "params"), controller.showRelease);
siteUpdatesRouter.get("/:slug", controller.showPublic);
