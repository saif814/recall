import type { Request, Response } from "express";
import { searchQuerySchema } from "@recall/shared";
import { getUserId } from "../middleware/auth";
import { HttpError } from "../utils/errors";
import { config } from "../config";
import { embeddings } from "../services/embedding.service";
import { reindexUser } from "../services/embeddingQueue";
import { getSearchStatus, search } from "../services/search/search.service";

export async function query(req: Request, res: Response) {
  const params = searchQuerySchema.parse(req.query);
  res.json(await search(getUserId(req), params));
}

export async function status(req: Request, res: Response) {
  res.json(await getSearchStatus(getUserId(req)));
}

/** Queues embedding generation for every resource that does not have an up-to-date embedding. */
export async function reindex(req: Request, res: Response) {
  if (!config.embeddingsEnabled) {
    throw new HttpError(409, "SEMANTIC_DISABLED", "Semantic search is disabled on this server (EMBEDDINGS_ENABLED=false)");
  }
  if (!(await embeddings.isAvailable())) {
    const reason = (await embeddings.getAvailability()).reason ?? "Ollama is unavailable";
    throw new HttpError(503, "SEMANTIC_UNAVAILABLE", reason);
  }
  const queued = await reindexUser(getUserId(req));
  res.status(202).json({ queued });
}
