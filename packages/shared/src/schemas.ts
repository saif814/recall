import { z } from "zod";
import { CONTENT_TYPES, LIMITS, SEARCH_MODES, SORT_OPTIONS } from "./constants";
import { TAG_REGEX, normalizeTag } from "./tags";

export const emailSchema = z.string().trim().toLowerCase().email().max(254);
export const passwordSchema = z.string().min(LIMITS.passwordMin).max(LIMITS.passwordMax);

export const registerSchema = z.object({ email: emailSchema, password: passwordSchema });
export const loginSchema = z.object({ email: emailSchema, password: z.string().min(1).max(LIMITS.passwordMax) });

export const urlSchema = z
  .string()
  .trim()
  .max(LIMITS.urlMax)
  .url()
  .refine((value) => /^https?:\/\//i.test(value), "Only http(s) URLs are supported");

export const tagSchema = z
  .string()
  .max(LIMITS.tagMax * 2)
  .transform(normalizeTag)
  .pipe(z.string().regex(TAG_REGEX, "Tags may contain letters, numbers and . _ + # - (max 40 characters)"));

export const tagsSchema = z
  .array(tagSchema)
  .max(LIMITS.tagsPerResource)
  .transform((tags) => Array.from(new Set(tags)));

export const contentTypeSchema = z.enum(CONTENT_TYPES);

export const createResourceSchema = z
  .object({
    url: urlSchema.optional(),
    title: z.string().trim().max(LIMITS.titleMax).optional(),
    description: z.string().trim().max(LIMITS.descriptionMax).optional(),
    selectedText: z.string().max(LIMITS.selectedTextMax).optional(),
    noteBody: z.string().max(LIMITS.noteBodyMax).optional(),
    tags: tagsSchema.optional(),
    contentType: contentTypeSchema.optional(),
    /** Set to false to skip fetching the page (the bookmark is stored with the supplied fields only). */
    extract: z.boolean().default(true),
  })
  .superRefine((value, ctx) => {
    if (!value.url) {
      if (value.selectedText?.trim()) {
        ctx.addIssue({ code: "custom", path: ["url"], message: "Selected text must be saved together with the page URL" });
      }
      if (!value.title?.trim() && !value.noteBody?.trim()) {
        ctx.addIssue({ code: "custom", path: ["title"], message: "Provide a URL, or a title or body for a note" });
      }
    }
  });

export const updateResourceSchema = z
  .object({
    title: z.string().trim().min(1).max(LIMITS.titleMax).optional(),
    description: z.string().trim().max(LIMITS.descriptionMax).optional(),
    tags: tagsSchema.optional(),
    noteBody: z.string().max(LIMITS.noteBodyMax).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "Provide at least one field to update");

const csvTypes = z
  .string()
  .optional()
  .transform((v) => (v ? v.split(",").map((s) => s.trim()).filter(Boolean) : []))
  .pipe(z.array(contentTypeSchema).max(CONTENT_TYPES.length));

const pageSchema = z.coerce.number().int().min(1).max(10_000).default(1);
const limitSchema = z.coerce.number().int().min(1).max(50).default(20);

export const listQuerySchema = z.object({
  page: pageSchema,
  limit: limitSchema,
  type: csvTypes,
  tag: tagSchema.optional(),
  q: z.string().trim().max(100).optional(),
  sort: z.enum(SORT_OPTIONS).default("newest"),
});

export const searchQuerySchema = z.object({
  q: z.string().trim().min(1).max(LIMITS.searchQueryMax),
  page: pageSchema,
  limit: limitSchema,
  type: csvTypes,
  tag: tagSchema.optional(),
  mode: z.enum(SEARCH_MODES).default("auto"),
});

export const renameTagSchema = z.object({ name: tagSchema });

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type CreateResourceInput = z.infer<typeof createResourceSchema>;
export type CreateResourceRequest = z.input<typeof createResourceSchema>;
export type UpdateResourceInput = z.infer<typeof updateResourceSchema>;
export type ListQuery = z.infer<typeof listQuerySchema>;
export type SearchQuery = z.infer<typeof searchQuerySchema>;
