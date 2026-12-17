import { Types } from "mongoose";
import {
  LIMITS,
  type ContentType,
  type CreateResourceInput,
  type CreateResourceResponse,
  type ExtractionStatus,
  type ListQuery,
  type Paginated,
  type ResourceDetail,
  type ResourceListItem,
  type ResourceStats,
  type UpdateResourceInput,
} from "@recall/shared";
import { Resource } from "../models/Resource";
import { conflict, badRequest, notFound } from "../utils/errors";
import { cleanBlock, cleanLine, escapeRegex } from "../utils/text";
import { detectContentType, normalizeUrl } from "../utils/url";
import { enqueueEmbedding } from "./embeddingQueue";
import { extractMetadata, type ExtractedMetadata } from "./metadata.service";

export const oid = (id: string) => new Types.ObjectId(id);

type LeanResource = {
  _id: unknown;
  title: string;
  url?: string | null;
  domain?: string | null;
  description?: string;
  contentType: ContentType;
  tags?: string[];
  thumbnail?: string | null;
  embeddingStatus?: string;
  createdAt?: Date;
  updatedAt?: Date;
  extractedText?: string;
  selectedText?: string;
};

export function toListItem(doc: LeanResource): ResourceListItem {
  return {
    id: String(doc._id),
    title: doc.title,
    url: doc.url ?? null,
    domain: doc.domain ?? null,
    description: doc.description ?? "",
    contentType: doc.contentType,
    tags: doc.tags ?? [],
    thumbnail: doc.thumbnail ?? null,
    embeddingStatus: (doc.embeddingStatus as ResourceListItem["embeddingStatus"]) ?? "none",
    createdAt: (doc.createdAt ?? new Date(0)).toISOString(),
    updatedAt: (doc.updatedAt ?? new Date(0)).toISOString(),
  };
}

export function toDetail(doc: LeanResource): ResourceDetail {
  return { ...toListItem(doc), extractedText: doc.extractedText ?? "", selectedText: doc.selectedText ?? "" };
}

function firstLine(text: string, max = 80): string {
  const line = text.split("\n").find((l) => l.trim()) ?? "";
  return line.trim().slice(0, max);
}

export async function createResource(userId: string, input: CreateResourceInput): Promise<CreateResourceResponse> {
  const tags = input.tags ?? [];
  const userOid = oid(userId);
  let extraction: CreateResourceResponse["extraction"] = { status: "skipped" };

  let fields: Record<string, any>;

  if (input.url) {
    const { url, urlKey, domain, parsed } = normalizeUrl(input.url);
    const selected = input.selectedText ? cleanBlock(input.selectedText, LIMITS.selectedTextMax) : "";
    const isSelection = selected.length > 0;

    if (!isSelection) {
      const existing = await Resource.findOne({ userId: userOid, urlKey }).select("_id title").lean();
      if (existing) throw conflict("DUPLICATE_RESOURCE", "You already saved this page", { id: String(existing._id) });
    }

    const userTitle = input.title ? cleanLine(input.title, LIMITS.titleMax) : "";
    let metadata: ExtractedMetadata | undefined;
    // A selection that already comes with a title does not need a page fetch.
    if (input.extract && !(isSelection && userTitle)) {
      const result = await extractMetadata(url);
      extraction = { status: result.status as ExtractionStatus, message: result.message };
      metadata = result.metadata;
    }

    let contentType: ContentType = input.contentType ?? (isSelection ? "selection" : detectContentType(parsed));
    if (!input.contentType && !isSelection && contentType === "website" && metadata?.contentType) contentType = metadata.contentType;

    fields = {
      title: userTitle || metadata?.title || domain || url,
      description: input.description !== undefined ? cleanLine(input.description, LIMITS.descriptionMax) : (metadata?.description ?? ""),
      extractedText: metadata?.extractedText ?? "",
      selectedText: selected,
      thumbnail: metadata?.thumbnail ?? null,
      contentType,
      url,
      domain,
      urlKey: isSelection ? undefined : urlKey,
    };
  } else {
    const body = cleanBlock(input.noteBody ?? "", LIMITS.noteBodyMax);
    const title = input.title ? cleanLine(input.title, LIMITS.titleMax) : firstLine(body);
    if (!title) throw badRequest("A note needs a title or some text");
    fields = {
      title,
      description: input.description ? cleanLine(input.description, LIMITS.descriptionMax) : "",
      extractedText: body,
      contentType: "note",
      url: null,
      domain: null,
    };
  }

  let doc;
  try {
    doc = await Resource.create({ ...fields, tags, userId: userOid });
  } catch (err) {
    if ((err as { code?: number }).code === 11000) throw conflict("DUPLICATE_RESOURCE", "You already saved this page");
    throw err;
  }
  enqueueEmbedding(String(doc._id));

  const detail = await getResource(userId, String(doc._id));
  return { resource: detail, extraction };
}

export async function listResources(userId: string, query: ListQuery): Promise<Paginated<ResourceListItem>> {
  const filter: Record<string, any> = { userId: oid(userId) };
  if (query.type.length) filter.contentType = { $in: query.type };
  if (query.tag) filter.tags = query.tag;
  if (query.q) {
    const re = new RegExp(escapeRegex(query.q), "i");
    filter.$or = [{ title: re }, { domain: re }];
  }

  const sort: Record<string, 1 | -1> =
    query.sort === "oldest" ? { createdAt: 1, _id: 1 } : query.sort === "title" ? { title: 1, _id: 1 } : { createdAt: -1, _id: -1 };

  let find = Resource.find(filter).sort(sort).skip((query.page - 1) * query.limit).limit(query.limit);
  if (query.sort === "title") find = find.collation({ locale: "en", strength: 2 });

  // extractedText, selectedText and embedding are select:false, so list responses stay small.
  const [docs, total] = await Promise.all([find.lean(), Resource.countDocuments(filter)]);
  return {
    items: docs.map((d) => toListItem(d as unknown as LeanResource)),
    total,
    page: query.page,
    limit: query.limit,
    pages: Math.max(1, Math.ceil(total / query.limit)),
  };
}

export async function getResource(userId: string, id: string): Promise<ResourceDetail> {
  if (!Types.ObjectId.isValid(id)) throw notFound("Resource not found");
  const doc = await Resource.findOne({ _id: id, userId: oid(userId) })
    .select("+extractedText +selectedText")
    .lean();
  if (!doc) throw notFound("Resource not found");
  return toDetail(doc as unknown as LeanResource);
}

export async function updateResource(userId: string, id: string, input: UpdateResourceInput): Promise<ResourceDetail> {
  if (!Types.ObjectId.isValid(id)) throw notFound("Resource not found");
  const existing = await Resource.findOne({ _id: id, userId: oid(userId) }).select("contentType").lean();
  if (!existing) throw notFound("Resource not found");

  const set: Record<string, any> = {};
  if (input.title !== undefined) {
    const title = cleanLine(input.title, LIMITS.titleMax);
    if (!title) throw badRequest("Title cannot be empty");
    set.title = title;
  }
  if (input.description !== undefined) set.description = cleanLine(input.description, LIMITS.descriptionMax);
  if (input.tags !== undefined) set.tags = input.tags;
  if (input.noteBody !== undefined) {
    if (existing.contentType !== "note") throw badRequest("Only notes have an editable body");
    set.extractedText = cleanBlock(input.noteBody, LIMITS.noteBodyMax);
  }

  await Resource.updateOne({ _id: id, userId: oid(userId) }, { $set: { ...set, embeddingStatus: "none" } });
  enqueueEmbedding(id);
  return getResource(userId, id);
}

export async function deleteResource(userId: string, id: string): Promise<void> {
  if (!Types.ObjectId.isValid(id)) throw notFound("Resource not found");
  const result = await Resource.deleteOne({ _id: id, userId: oid(userId) });
  if (result.deletedCount === 0) throw notFound("Resource not found");
}

export async function getStats(userId: string): Promise<ResourceStats> {
  const rows = await Resource.aggregate<{ _id: string; count: number }>([
    { $match: { userId: oid(userId) } },
    { $group: { _id: "$contentType", count: { $sum: 1 } } },
  ]);
  const byType: Record<string, number> = {};
  let total = 0;
  for (const r of rows) {
    byType[r._id] = r.count;
    total += r.count;
  }
  return { total, byType };
}
