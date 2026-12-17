import "dotenv/config";
import { z } from "zod";

const flag = (def: "true" | "false") =>
  z.enum(["true", "false", "1", "0"]).default(def).transform((v) => v === "true" || v === "1");

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  MONGODB_URI: z.string().min(1).default("mongodb://127.0.0.1:27017/recall"),
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
  JWT_EXPIRES_IN: z.string().default("7d"),
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),
  CORS_ORIGINS: z.string().default("http://localhost:5173"),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  RATE_LIMIT_ENABLED: flag("true"),
  ALLOW_PRIVATE_URLS: flag("false"),
  EMBEDDINGS_ENABLED: flag("false"),
  OLLAMA_URL: z.string().url().default("http://127.0.0.1:11434"),
  EMBEDDING_MODEL: z.string().min(1).default("nomic-embed-text"),
  SEMANTIC_MIN_SCORE: z.coerce.number().min(0).max(1).default(0.5),
  ATLAS_VECTOR_INDEX: z.string().optional().default(""),
  FETCH_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60_000).default(8000),
  MAX_FETCH_BYTES: z.coerce.number().int().min(10_000).max(10_000_000).default(2_000_000),
});

export interface Config {
  nodeEnv: "development" | "test" | "production";
  port: number;
  mongodbUri: string;
  jwtSecret: string;
  jwtExpiresIn: string;
  bcryptRounds: number;
  corsOrigins: string[];
  trustProxy: number;
  rateLimitEnabled: boolean;
  /** Disables SSRF protection for private/loopback addresses. Tests and local demos only. */
  allowPrivateUrls: boolean;
  embeddingsEnabled: boolean;
  ollamaUrl: string;
  embeddingModel: string;
  semanticMinScore: number;
  atlasVectorIndex: string;
  fetchTimeoutMs: number;
  maxFetchBytes: number;
}

export function loadConfig(env: NodeJS.ProcessEnv): Config {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Invalid environment configuration:\n${lines}\nSee apps/api/.env.example`);
  }
  const e = parsed.data;
  if (e.NODE_ENV === "production" && e.ALLOW_PRIVATE_URLS) {
    throw new Error("ALLOW_PRIVATE_URLS must not be enabled in production");
  }
  return {
    nodeEnv: e.NODE_ENV,
    port: e.PORT,
    mongodbUri: e.MONGODB_URI,
    jwtSecret: e.JWT_SECRET,
    jwtExpiresIn: e.JWT_EXPIRES_IN,
    bcryptRounds: e.BCRYPT_ROUNDS,
    corsOrigins: e.CORS_ORIGINS.split(",").map((s) => s.trim().replace(/\/$/, "")).filter(Boolean),
    trustProxy: e.TRUST_PROXY,
    rateLimitEnabled: e.RATE_LIMIT_ENABLED,
    allowPrivateUrls: e.ALLOW_PRIVATE_URLS,
    embeddingsEnabled: e.EMBEDDINGS_ENABLED,
    ollamaUrl: e.OLLAMA_URL.replace(/\/$/, ""),
    embeddingModel: e.EMBEDDING_MODEL,
    semanticMinScore: e.SEMANTIC_MIN_SCORE,
    atlasVectorIndex: e.ATLAS_VECTOR_INDEX,
    fetchTimeoutMs: e.FETCH_TIMEOUT_MS,
    maxFetchBytes: e.MAX_FETCH_BYTES,
  };
}

/**
 * Process-wide configuration. It is a plain mutable object so that tests can flip individual flags
 * (for example `config.embeddingsEnabled = true`) without re-importing modules.
 */
export const config: Config = loadConfig(process.env);
