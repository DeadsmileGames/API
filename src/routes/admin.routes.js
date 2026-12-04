import { Router } from "express";
import rateLimit from "express-rate-limit";
import { requireAuth, requireRole } from "../middleware/requireAuth.js";
import { sendError } from "../utils/apiResponse.js";
import { validate } from "../middleware/validate.js";
import {
  newsletterPostSchema,
  videoPostSchema,
  gamePostSchema,
  adminIdSchema,
} from "../validators/admin.validators.js";
import * as controller from "../controllers/admin.controller.js";
import * as platformController from "../controllers/admin-platform.controller.js";
import * as specialThanksController from "../controllers/special-thanks.controller.js";
import { specialThanksPostSchema } from "../validators/special-thanks.validators.js";
import * as careersController from "../controllers/careers.controller.js";
import * as siteUpdatesController from "../controllers/site-updates.controller.js";
import { careerPostSchema, siteUpdatePostSchema, careerDecisionSchema } from "../validators/careers.validators.js";
import { sitePageKeySchema, sitePageAccessSchema } from "../validators/site-pages.validators.js";
import { adminListPageAccess, adminUpdatePageAccess } from "../services/sitePageAccess.service.js";
import {
  achievementAdminSchema,
  betaSchema,
  buildSchema,
  channelSchema,
  incidentSchema,
} from "../validators/admin-platform.validators.js";

export const adminRouter = Router();

adminRouter.use(rateLimit({
  windowMs: 60_000,
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === "test",
  handler: (_req, res) => sendError(res, 429, "RATE_LIMITED"),
}), requireAuth, requireRole("admin"));

adminRouter.post("/newsletter", validate(newsletterPostSchema), controller.newsletter);
adminRouter.post("/video", validate(videoPostSchema), controller.video);
adminRouter.get("/game/:id", validate(adminIdSchema, "params"), controller.gameDetails);
adminRouter.post("/game", validate(gamePostSchema), controller.game);
adminRouter.delete(
  "/newsletter/:id",
  validate(adminIdSchema, "params"),
  controller.deleteNewsletter,
);
adminRouter.delete(
  "/video/:id",
  validate(adminIdSchema, "params"),
  controller.deleteVideo,
);
adminRouter.delete("/game/:id", validate(adminIdSchema, "params"), controller.deleteGame);
adminRouter.put(
  "/newsletter/:id",
  validate(adminIdSchema, "params"),
  validate(newsletterPostSchema),
  controller.updateNewsletter,
);

adminRouter.put(
  "/video/:id",
  validate(adminIdSchema, "params"),
  validate(videoPostSchema),
  controller.updateVideo,
);

adminRouter.put(
  "/game/:id",
  validate(adminIdSchema, "params"),
  validate(gamePostSchema),
  controller.updateGame,
);
adminRouter.get("/platform", platformController.overview);
adminRouter.post(
  "/platform/channels",
  validate(channelSchema),
  platformController.channel,
);
adminRouter.post("/platform/builds", validate(buildSchema), platformController.build);
adminRouter.post(
  "/platform/achievements",
  validate(achievementAdminSchema),
  platformController.achievement,
);
adminRouter.post("/platform/beta", validate(betaSchema), platformController.beta);
adminRouter.post(
  "/platform/incidents",
  validate(incidentSchema),
  platformController.incident,
);

adminRouter.get("/careers", careersController.adminListJobs);
adminRouter.post("/careers", validate(careerPostSchema), careersController.adminCreateJob);
adminRouter.put("/careers/:id", validate(adminIdSchema, "params"), validate(careerPostSchema), careersController.adminUpdateJob);
adminRouter.delete("/careers/:id", validate(adminIdSchema, "params"), careersController.adminCloseJob);
adminRouter.get("/careers/applications", careersController.adminListApplications);
adminRouter.patch("/careers/applications/:id/decision", validate(adminIdSchema, "params"), validate(careerDecisionSchema), careersController.adminDecideApplication);
adminRouter.get("/site-updates", siteUpdatesController.adminList);
adminRouter.post("/site-updates", validate(siteUpdatePostSchema), siteUpdatesController.adminCreate);
adminRouter.put("/site-updates/:id", validate(adminIdSchema, "params"), validate(siteUpdatePostSchema), siteUpdatesController.adminUpdate);
adminRouter.delete("/site-updates/:id", validate(adminIdSchema, "params"), siteUpdatesController.adminDelete);
adminRouter.get("/site-pages", adminListPageAccess);
adminRouter.patch(
  "/site-pages/:pageKey",
  validate(sitePageKeySchema, "params"),
  validate(sitePageAccessSchema),
  adminUpdatePageAccess,
);

adminRouter.post(
  "/special-thanks",
  validate(specialThanksPostSchema),
  specialThanksController.create,
);
adminRouter.delete(
  "/special-thanks/:id",
  validate(adminIdSchema, "params"),
  specialThanksController.remove,
);
