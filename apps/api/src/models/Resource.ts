import { Schema, model, type InferSchemaType } from "mongoose";
import { CONTENT_TYPES } from "@recall/shared";

/**
 * Schema decisions (see docs/ARCHITECTURE.md):
 *  - Large / rarely needed fields (extractedText, selectedText, embedding) use `select: false`, so list
 *    endpoints and candidate queries never load them accidentally.
 *  - `urlKey` is a canonical form of the URL used for duplicate detection. It is only set for real
 *    bookmarks (not notes or selections) and the unique index is partial, so notes/selections never collide.
 *  - A compound text index with `userId` as prefix lets $text queries be scoped to one user efficiently.
 */
const resourceSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    title: { type: String, required: true, trim: true, maxlength: 300 },
    url: { type: String, default: null, maxlength: 2048 },
    urlKey: { type: String, default: undefined },
    description: { type: String, default: "", maxlength: 2000 },
    extractedText: { type: String, default: "", select: false },
    selectedText: { type: String, default: "", select: false },
    contentType: { type: String, enum: CONTENT_TYPES, default: "website", required: true },
    domain: { type: String, default: null, lowercase: true },
    tags: { type: [String], default: [] },
    thumbnail: { type: String, default: null, maxlength: 2048 },
    embedding: { type: [Number], select: false, default: undefined },
    embeddingModel: { type: String, default: undefined },
    embeddingStatus: { type: String, enum: ["none", "pending", "ready", "failed"], default: "none" },
  },
  { timestamps: true },
);

resourceSchema.index({ userId: 1, createdAt: -1 });
resourceSchema.index({ userId: 1, contentType: 1, createdAt: -1 });
resourceSchema.index({ userId: 1, tags: 1 });
resourceSchema.index({ userId: 1, domain: 1 });
resourceSchema.index(
  { userId: 1, urlKey: 1 },
  { unique: true, name: "user_urlkey_unique", partialFilterExpression: { urlKey: { $type: "string" } } },
);
resourceSchema.index(
  {
    userId: 1,
    title: "text",
    tags: "text",
    domain: "text",
    description: "text",
    selectedText: "text",
    extractedText: "text",
  },
  {
    name: "resource_text",
    weights: { title: 10, tags: 8, domain: 5, description: 4, selectedText: 3, extractedText: 1 },
    default_language: "english",
  },
);

export type ResourceDoc = InferSchemaType<typeof resourceSchema>;
export const Resource = model("Resource", resourceSchema);
