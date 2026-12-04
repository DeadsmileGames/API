import { Router } from "express";
import { requireAuth } from "../middleware/requireAuth.js";
import { validate } from "../middleware/validate.js";
import { publicWriteLimiter } from "../middleware/rateLimiters.js";
import { careerApplicationSchema } from "../validators/careers.validators.js";
import * as controller from "../controllers/careers.controller.js";

export const careersRouter = Router();
careersRouter.get("/", controller.listPublicJobs);
careersRouter.get("/:slug", controller.publicJob);
careersRouter.post("/:slug/applications", requireAuth, publicWriteLimiter, validate(careerApplicationSchema), controller.submitApplication);
