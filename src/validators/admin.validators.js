import { z } from "zod";
import { parseStoreBadge } from "../utils/storeBadge.js";
import { isHttpsUrl, isItchHttpsUrl, isSafeRelativePath } from "../utils/url.js";

const imageUrl = z
  .string()
  .trim()
  .max(2_000)
  .refine(
    (value) => !value || isHttpsUrl(value) || isSafeRelativePath(value),
    "Use an HTTPS URL without credentials or a safe relative path for images.",
  )
  .optional()
  .nullable();

const httpsUrl = z
  .string()
  .trim()
  .max(2_000)
  .refine(
    (value) => !value || isHttpsUrl(value),
    "URL must use HTTPS and cannot contain credentials.",
  )
  .optional()
  .nullable();

const itchPurchaseUrl = z
  .string()
  .trim()
  .max(2_000)
  .refine(
    (value) => !value || isItchHttpsUrl(value),
    "Use an HTTPS itch.io URL without credentials.",
  )
  .optional()
  .nullable();

export const adminIdSchema = z
  .object({
    id: z.string().uuid(),
  })
  .strict();

export const newsletterPostSchema = z
  .object({
    title: z.string().trim().min(2).max(180),
    excerpt: z.string().trim().max(500).optional().default(""),
    body: z.string().trim().min(1).max(30_000),
    gameId: z.string().uuid().optional().nullable(),
    image: imageUrl,
  })
  .strict();

export const videoPostSchema = z
  .object({
    title: z.string().trim().min(2).max(180),
    category: z.string().trim().min(1).max(80),
    thumbnail: imageUrl,
    thumbnailEn: imageUrl,
    thumbnailPtBr: imageUrl,
    thumbnailEs: imageUrl,
    videoUrl: httpsUrl,
    durationSeconds: z.coerce.number().int().min(0).max(86_400).optional().nullable(),
  })
  .strict();

export const gamePostSchema = z
  .object({
    title: z.string().trim().min(2).max(180),
    slug: z
      .string()
      .trim()
      .min(2)
      .max(120)
      .regex(/^[a-z0-9-]+$/),
    shortDescription: z.string().trim().min(1).max(500),
    description: z.string().trim().max(30_000).optional().default(""),
    status: z.enum(["announced", "in_development", "released"]).default("announced"),
    releaseDate: z.string().date().optional().nullable(),
    heroImage: imageUrl,
    coverImage: imageUrl,
    logoImage: imageUrl,
    trailerUrl: httpsUrl,
    featured: z.boolean().default(false),
    genres: z.array(z.string().trim().min(1).max(50)).max(10).default([]),
    platforms: z.array(z.string().trim().min(1).max(50)).max(10).default([]),
    accessType: z.enum(["free", "paid"]),
    itchUrl: itchPurchaseUrl,
    microsoftStoreBadge: z
      .string()
      .trim()
      .max(4_000)
      .optional()
      .nullable()
      .superRefine((value, ctx) => {
        try {
          parseStoreBadge(value);
        } catch {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Invalid Microsoft Store badge.",
          });
        }
      }),
    purchaseUrl: itchPurchaseUrl,
    itchGameId: z.coerce.number().int().positive().safe().optional().nullable(),
    downloadUrl: httpsUrl,
    preorderEnabled: z.boolean().default(false),
    preorderStartsAt: z.string().datetime({ offset: true }).optional().nullable(),
    preorderEndsAt: z.string().datetime({ offset: true }).optional().nullable(),
    preorderAgeRatings: z.object({
      en: z.number().int().min(0).max(21),
      "pt-BR": z.number().int().min(0).max(21),
      es: z.number().int().min(0).max(21),
    }).strict().default({ en: 13, "pt-BR": 13, es: 13 }),
    preorderRewardType: z.enum(["video", "wallpapers", "package", "other"]).optional().nullable(),
    preorderRewardDescription: z.string().trim().max(2000).optional().default(""),
    preorderRewardZipBase64: z.string().max(1_800_000).optional().nullable(),
    preorderRewardZipExisting: z.boolean().optional().default(false),
    preorderRewardWallpapers: z.array(imageUrl).max(20).default([]),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.preorderEnabled && data.accessType !== "free") {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["accessType"], message: "Only free games can have an on-site pre-order." });
    }
    if (data.preorderEnabled) {
      if (!data.preorderStartsAt || !data.preorderEndsAt ||
          new Date(data.preorderEndsAt).getTime() <= new Date(data.preorderStartsAt).getTime()) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["preorderEndsAt"], message: "Preorder end must be after its start." });
      }
      if (!data.preorderRewardType || (!data.preorderRewardZipBase64 && !data.preorderRewardZipExisting)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["preorderRewardZipBase64"], message: "Choose a reward type and upload a ZIP reward." });
      } else if (data.preorderRewardZipBase64) {
        try {
          const encoded = data.preorderRewardZipBase64.trim();
          if (!encoded || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded) || encoded.length % 4 === 1) {
            throw new Error("Invalid base64");
          }
          const zip = Buffer.from(encoded, "base64");
          if (zip.length < 4 || zip.subarray(0, 2).toString("ascii") !== "PK") throw new Error("Invalid ZIP");
        } catch {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["preorderRewardZipBase64"], message: "Reward must be a valid ZIP file." });
        }
      }
    }

    if (
      data.accessType === "paid" &&
      data.downloadUrl &&
      (!data.purchaseUrl || !data.itchGameId)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["purchaseUrl"],
        message: "Paid games require itch.io purchase URL and game ID.",
      });
    }
    if (data.accessType === "paid" && !data.purchaseUrl && !data.microsoftStoreBadge) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["purchaseUrl"],
        message: "Paid games require a store.",
      });
    }
  });
