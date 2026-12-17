import { config } from "../config";

export interface EmbeddingAvailability {
  enabled: boolean;
  reachable: boolean;
  modelAvailable: boolean;
  reason?: string;
}

const AVAILABILITY_TTL_MS = 30_000;
let cache: { at: number; value: EmbeddingAvailability } | undefined;

async function ollamaFetch(path: string, init?: RequestInit, timeoutMs = 5000): Promise<Response> {
  return fetch(`${config.ollamaUrl}${path}`, { ...init, signal: AbortSignal.timeout(timeoutMs) });
}

export function normalizeVector(vector: number[]): number[] {
  let sum = 0;
  for (const v of vector) sum += v * v;
  const norm = Math.sqrt(sum);
  return norm === 0 ? vector : vector.map((v) => v / norm);
}

export function cosine(a: ArrayLike<number>, b: ArrayLike<number>): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i]! * b[i]!;
    na += a[i]! * a[i]!;
    nb += b[i]! * b[i]!;
  }
  return na === 0 || nb === 0 ? 0 : dot / (Math.sqrt(na) * Math.sqrt(nb));
}

/**
 * Embedding provider backed by a local Ollama server. Exposed as a plain object so tests can replace
 * individual methods with spies. Nothing here is required for the app to work: callers must treat any
 * failure as "semantic search is unavailable" and fall back to keyword search.
 */
export const embeddings = {
  /** Checks (with a short cache) that Ollama is reachable and the configured model is pulled. */
  async getAvailability(force = false): Promise<EmbeddingAvailability> {
    if (!config.embeddingsEnabled) {
      return { enabled: false, reachable: false, modelAvailable: false, reason: "Semantic search is disabled (EMBEDDINGS_ENABLED=false)" };
    }
    if (!force && cache && Date.now() - cache.at < AVAILABILITY_TTL_MS) return cache.value;
    let value: EmbeddingAvailability;
    try {
      const res = await ollamaFetch("/api/tags");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = (await res.json()) as { models?: Array<{ name?: string; model?: string }> };
      const names = (body.models ?? []).map((m) => m.name ?? m.model ?? "");
      const present = names.some((n) => n === config.embeddingModel || n.startsWith(`${config.embeddingModel}:`));
      value = present
        ? { enabled: true, reachable: true, modelAvailable: true }
        : { enabled: true, reachable: true, modelAvailable: false, reason: `Model "${config.embeddingModel}" is not installed. Run: ollama pull ${config.embeddingModel}` };
    } catch (err) {
      value = { enabled: true, reachable: false, modelAvailable: false, reason: `Ollama is not reachable at ${config.ollamaUrl} (${(err as Error).message})` };
    }
    cache = { at: Date.now(), value };
    return value;
  },

  async isAvailable(): Promise<boolean> {
    const a = await embeddings.getAvailability();
    return a.enabled && a.reachable && a.modelAvailable;
  },

  /** Returns a unit-length embedding vector. Throws if the provider fails. */
  async embed(text: string, kind: "document" | "query"): Promise<number[]> {
    const prefix = config.embeddingModel.startsWith("nomic-embed-text") ? (kind === "query" ? "search_query: " : "search_document: ") : "";
    const input = `${prefix}${text}`.slice(0, 8000);

    let res = await ollamaFetch("/api/embed", jsonPost({ model: config.embeddingModel, input }), 30_000);
    let vector: unknown;
    if (res.status === 404) {
      // Older Ollama versions only know the legacy endpoint.
      res = await ollamaFetch("/api/embeddings", jsonPost({ model: config.embeddingModel, prompt: input }), 30_000);
      if (!res.ok) throw new Error(`Ollama responded with HTTP ${res.status}`);
      vector = ((await res.json()) as { embedding?: unknown }).embedding;
    } else {
      if (!res.ok) throw new Error(`Ollama responded with HTTP ${res.status}`);
      vector = ((await res.json()) as { embeddings?: unknown[] }).embeddings?.[0];
    }
    if (!Array.isArray(vector) || vector.length === 0 || !vector.every((n) => typeof n === "number" && Number.isFinite(n))) {
      throw new Error("Ollama returned an invalid embedding");
    }
    return normalizeVector(vector as number[]);
  },

  resetCache() {
    cache = undefined;
  },
};

function jsonPost(body: unknown): RequestInit {
  return { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
}

export function buildEmbeddingText(r: {
  title: string;
  tags?: string[];
  domain?: string | null;
  description?: string;
  selectedText?: string;
  extractedText?: string;
}): string {
  return [
    r.title,
    r.tags?.length ? `Tags: ${r.tags.join(", ")}` : "",
    r.domain ?? "",
    r.description ?? "",
    (r.selectedText ?? "").slice(0, 2000),
    (r.extractedText ?? "").slice(0, 4000),
  ]
    .filter(Boolean)
    .join("\n")
    .slice(0, 6000);
}
