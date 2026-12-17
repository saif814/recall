import { config } from "../../config";
import { Resource } from "../../models/Resource";
import { cosine } from "../embedding.service";
import { oid } from "../resource.service";

export interface SemanticHit {
  doc: Record<string, any>;
  cosine: number;
}

/** Upper bound on documents streamed per semantic query in the portable (non-Atlas) code path. */
export const SCAN_LIMIT = 5000;

/**
 * Finds the resources most similar to a query vector, scoped to one user.
 *
 * - With ATLAS_VECTOR_INDEX configured it uses MongoDB Atlas `$vectorSearch` (approximate nearest neighbour).
 * - Otherwise (or if Atlas fails) it streams the user's embeddings through a cursor and keeps only the top-k in
 *   memory. This works on any MongoDB deployment and is fine for personal libraries (thousands of items).
 */
export async function findSimilar(
  userId: string,
  queryVector: number[],
  baseFilter: Record<string, any>,
  k: number,
): Promise<SemanticHit[]> {
  if (config.atlasVectorIndex) {
    try {
      return await atlasSearch(userId, queryVector, baseFilter, k);
    } catch (err) {
      console.warn("[search] Atlas $vectorSearch failed, falling back to cursor scan:", (err as Error).message);
    }
  }
  return scan(queryVector, baseFilter, k);
}

async function scan(queryVector: number[], baseFilter: Record<string, any>, k: number): Promise<SemanticHit[]> {
  const filter = { ...baseFilter, embeddingStatus: "ready", embeddingModel: config.embeddingModel };
  const cursor = Resource.find(filter).select("+embedding").sort({ createdAt: -1 }).limit(SCAN_LIMIT).lean().cursor();
  const top: SemanticHit[] = [];
  for await (const doc of cursor) {
    const embedding = (doc as any).embedding as number[] | undefined;
    if (!embedding || embedding.length !== queryVector.length) continue;
    const score = cosine(embedding, queryVector);
    if (score < config.semanticMinScore) continue;
    if (top.length === k && score <= top[top.length - 1]!.cosine) continue;
    delete (doc as any).embedding; // do not keep large vectors around
    top.push({ doc: doc as Record<string, any>, cosine: score });
    top.sort((a, b) => b.cosine - a.cosine);
    if (top.length > k) top.pop();
  }
  return top;
}

async function atlasSearch(
  userId: string,
  queryVector: number[],
  baseFilter: Record<string, any>,
  k: number,
): Promise<SemanticHit[]> {
  const rows = await Resource.aggregate([
    {
      $vectorSearch: {
        index: config.atlasVectorIndex,
        path: "embedding",
        queryVector,
        numCandidates: Math.max(100, k * 10),
        limit: k,
        filter: { userId: oid(userId) },
      },
    },
    { $project: { extractedText: 0, selectedText: 0, embedding: 0, score: { $meta: "vectorSearchScore" } } },
  ] as any[]);

  const types = (baseFilter.contentType as { $in?: string[] } | undefined)?.$in;
  const tag = baseFilter.tags as string | undefined;
  return rows
    .map((row) => ({ doc: row as Record<string, any>, cosine: (row.score as number) * 2 - 1 })) // Atlas cosine score = (1 + cos) / 2
    .filter((hit) => hit.cosine >= config.semanticMinScore)
    .filter((hit) => !types || types.includes(hit.doc.contentType))
    .filter((hit) => !tag || (hit.doc.tags ?? []).includes(tag));
}
