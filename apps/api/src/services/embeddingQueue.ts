import { Types } from "mongoose";
import { config } from "../config";
import { Resource } from "../models/Resource";
import { buildEmbeddingText, embeddings } from "./embedding.service";

/**
 * Minimal in-process background queue. Embedding generation can take seconds per resource, so it never
 * runs inside a request. Pending work is lost on restart, which is why `/api/search/reindex` exists:
 * it re-enqueues every resource that has no up-to-date embedding.
 */
const queue: string[] = [];
let running = false;

export function enqueueEmbedding(id: string): void {
  if (!config.embeddingsEnabled) return;
  if (!queue.includes(id)) queue.push(id);
  void run();
}

async function run(): Promise<void> {
  if (running) return;
  running = true;
  try {
    while (queue.length > 0) {
      const id = queue.shift()!;
      try {
        await processOne(id);
      } catch (err) {
        console.error(`[embedding] failed for ${id}:`, (err as Error).message);
      }
    }
  } finally {
    running = false;
  }
}

async function processOne(id: string): Promise<void> {
  const doc = await Resource.findById(id).select("+extractedText +selectedText").lean();
  if (!doc) return;
  if (!(await embeddings.isAvailable())) {
    await Resource.updateOne({ _id: id }, { $set: { embeddingStatus: "none" } });
    return;
  }
  try {
    const vector = await embeddings.embed(buildEmbeddingText(doc), "document");
    await Resource.updateOne(
      { _id: id },
      { $set: { embedding: vector, embeddingModel: config.embeddingModel, embeddingStatus: "ready" } },
    );
  } catch (err) {
    await Resource.updateOne({ _id: id }, { $set: { embeddingStatus: "failed" } });
    throw err;
  }
}

/** Resolves when the queue is empty and idle. Used by tests and graceful shutdown. */
export async function drainEmbeddingQueue(): Promise<void> {
  while (running || queue.length > 0) await new Promise((r) => setTimeout(r, 10));
}

/** Enqueues all of a user's resources that have no embedding for the current model. Returns how many. */
export async function reindexUser(userId: string, limit = 1000): Promise<number> {
  const docs = await Resource.find({
    userId: new Types.ObjectId(userId),
    $or: [{ embeddingStatus: { $ne: "ready" } }, { embeddingModel: { $ne: config.embeddingModel } }],
  })
    .select("_id")
    .limit(limit)
    .lean();
  for (const d of docs) enqueueEmbedding(String(d._id));
  return docs.length;
}
