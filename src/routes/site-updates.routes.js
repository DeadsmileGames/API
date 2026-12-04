import { Router } from "express";
import * as controller from "../controllers/site-updates.controller.js";

export const siteUpdatesRouter = Router();
siteUpdatesRouter.get("/", controller.listPublic);
siteUpdatesRouter.get("/:slug", controller.showPublic);
