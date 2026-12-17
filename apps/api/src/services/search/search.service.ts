import type { SearchQuery, SearchResponse, SearchResult, SearchStatus } from "@recall/shared";
import { normalizeTag } from "@recall/shared";
import { config } from "../../config";
import { Resource } from "../../models/Resource";
import { escapeRegex } from "../../utils/text";
import { embeddings } from "../embedding.service";
import { oid, toListItem } from "../resource.service";
import { buildExcerpt } from "./excerpt";
import { scoreSignals, type Signals } from "./ranking";
import { normalizeForCompare, tokenize } from "./tokenize";
import { findSimilar, type SemanticHit } from "./vector";

const CANDIDATES = 100;
const SEMANTIC_CANDIDATES = 50;
const DOMAIN_NOISE = new Set(["www"]);

type Doc = Record<string, any>;
interface Candidate {
  doc: Doc;
  textScore: number | null;
  cosine: number | null;
}

const LIGHT_PROJECTION = { extractedText: 0, selectedText: 0, embedding: 0 } as const;

async function textCandidates(base: Record<string, any>, query: string): Promise<Doc[]> {
  try {
    return (await Resource.find({ ...base, $text: { $search: query } })
      .select({ score: { $meta: "textScore" }, ...LIGHT_PROJECTION })
      .sort({ score: { $meta: "textScore" } })
      .limit(CANDIDATES)
      .lean()) as Doc[];
  } catch (err) {
    // A missing text index must not take search down: partial matching and semantic search still work.
    console.warn("[search] $text query failed:", (err as Error).message);
    return [];
  }
}

async function partialCandidates(base: Record<string, any>, query: string, tokens: string[]): Promise<Doc[]> {
  const patterns = [query, ...tokens].map((t) => new RegExp(escapeRegex(t), "i"));
  const or = patterns.flatMap((re) => [{ title: re }, { domain: re }, { tags: re }]);
  return (await Resource.find({ ...base, $or: or })
    .select(LIGHT_PROJECTION)
    .sort({ createdAt: -1 })
    .limit(CANDIDATES)
    .lean()) as Doc[];
}

function computeSignals(c: Candidate, query: string, tokens: string[], maxText: number): Signals {
  const title = String(c.doc.title ?? "").toLowerCase();
  const normalizedQuery = normalizeForCompare(query);
  const tags: string[] = c.doc.tags ?? [];
  const domain: string = c.doc.domain ?? "";
  const n = tokens.length;

  const exactTitle = normalizeForCompare(String(c.doc.title ?? "")) === normalizedQuery;
  const titleFrac = n > 0 ? tokens.filter((t) => title.includes(t)).length / n : title.includes(normalizedQuery) ? 1 : 0;

  const wholeQueryIsTag = tags.includes(normalizeTag(query));
  const exactTokens = tokens.filter((t) => tags.includes(t));
  const tagExactFrac = wholeQueryIsTag ? 1 : n > 0 ? exactTokens.length / n : 0;
  const tagPartialFrac =
    n > 0 ? tokens.filter((t) => !tags.includes(t) && tags.some((tag) => tag.includes(t))).length / n : 0;

  const labels = domain.split(".").slice(0, -1).filter((l) => l && !DOMAIN_NOISE.has(l));
  const domainMatch =
    domain.length > 0 &&
    (normalizedQuery.includes(domain.replace(/\./g, " ")) ||
      tokens.some((t) => t.length >= 3 && labels.some((l) => l === t || l.includes(t))));

  return {
    exactTitle,
    titleFrac,
    tagExactFrac,
    tagPartialFrac,
    domainMatch,
    textScore: c.textScore !== null && maxText > 0 ? c.textScore / maxText : null,
    cosine: c.cosine,
  };
}

export async function search(userId: string, q: SearchQuery): Promise<SearchResponse> {
  const query = q.q;
  const tokens = tokenize(query);
  const base: Record<string, any> = { userId: oid(userId) };
  if (q.type.length) base.contentType = { $in: q.type };
  if (q.tag) base.tags = q.tag;

  // --- Optional semantic layer: embed the query. Any failure degrades to keyword-only search. ---
  const semantic: SearchResponse["semantic"] = { requested: q.mode !== "keyword", used: false };
  let queryVector: number[] | null = null;
  if (semantic.requested) {
    try {
      if (await embeddings.isAvailable()) {
        queryVector = await embeddings.embed(query, "query");
      } else {
        semantic.reason = (await embeddings.getAvailability()).reason ?? "Semantic search is unavailable";
      }
    } catch (err) {
      semantic.reason = `Semantic search failed: ${(err as Error).message}`;
    }
  }
  if (q.mode === "semantic" && !queryVector) {
    semantic.reason = `${semantic.reason ?? "Semantic search is unavailable"}. Showing keyword results instead.`;
  }

  const [textHits, partialHits, semanticHits] = await Promise.all([
    textCandidates(base, query),
    partialCandidates(base, query, tokens),
    queryVector ? findSimilar(userId, queryVector, base, SEMANTIC_CANDIDATES).catch((err): SemanticHit[] => {
      semantic.reason = `Semantic search failed: ${(err as Error).message}`;
      return [];
    }) : Promise.resolve([] as SemanticHit[]),
  ]);
  semantic.used = queryVector !== null && !semantic.reason;

  // --- Merge candidates from every signal source (deduplicated by id). ---
  const merged = new Map<string, Candidate>();
  const upsert = (doc: Doc): Candidate => {
    const id = String(doc._id);
    let c = merged.get(id);
    if (!c) {
      c = { doc, textScore: null, cosine: null };
      merged.set(id, c);
    }
    return c;
  };
  for (const doc of textHits) upsert(doc).textScore = typeof doc.score === "number" ? doc.score : 0;
  for (const doc of partialHits) upsert(doc);
  for (const hit of semanticHits) upsert(hit.doc).cosine = hit.cosine;

  const maxText = Math.max(0, ...textHits.map((d) => (typeof d.score === "number" ? d.score : 0)));

  const ranked = Array.from(merged.values())
    .map((c) => {
      const { score, matchTypes } = scoreSignals(computeSignals(c, query, tokens, maxText), config.semanticMinScore);
      return { c, score, matchTypes };
    })
    .filter((r) => r.score > 0 && r.matchTypes.length > 0)
    .sort((a, b) => b.score - a.score || new Date(b.c.doc.createdAt).getTime() - new Date(a.c.doc.createdAt).getTime());

  const total = ranked.length;
  const pageItems = ranked.slice((q.page - 1) * q.limit, q.page * q.limit);

  // --- Excerpts need the (large) text fields, so they are fetched only for the visible page. ---
  const textRows = pageItems.length
    ? ((await Resource.find({ _id: { $in: pageItems.map((r) => r.c.doc._id) }, userId: oid(userId) })
        .select("+extractedText +selectedText description")
        .lean()) as Doc[])
    : [];
  const byId = new Map(textRows.map((d) => [String(d._id), d]));

  const results: SearchResult[] = pageItems.map(({ c, score, matchTypes }) => {
    const full = byId.get(String(c.doc._id)) ?? c.doc;
    return {
      ...toListItem(c.doc as any),
      excerpt: buildExcerpt([full.description, full.selectedText, full.extractedText], tokens),
      matchType: matchTypes[0]!,
      matchTypes,
      score: Math.round(score * 100) / 100,
    };
  });

  return { query, results, total, page: q.page, limit: q.limit, semantic };
}

export async function getSearchStatus(userId: string): Promise<SearchStatus> {
  const availability = await embeddings.getAvailability();
  const [embedded, total] = await Promise.all([
    Resource.countDocuments({ userId: oid(userId), embeddingStatus: "ready", embeddingModel: config.embeddingModel }),
    Resource.countDocuments({ userId: oid(userId) }),
  ]);
  return {
    semanticEnabled: availability.enabled,
    ollamaReachable: availability.reachable,
    modelAvailable: availability.modelAvailable,
    model: config.embeddingModel,
    reason: availability.reason,
    embedded,
    total,
  };
}
