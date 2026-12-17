import mongoose from "mongoose";
import { createApp } from "./app";
import { config } from "./config";
import { connectDb } from "./db";
import { drainEmbeddingQueue } from "./services/embeddingQueue";

async function main() {
  await connectDb(config.mongodbUri);
  const app = createApp();
  const server = app.listen(config.port, () => {
    console.log(`Recall API listening on http://localhost:${config.port} (${config.nodeEnv})`);
    console.log(`Semantic search: ${config.embeddingsEnabled ? `enabled (${config.embeddingModel} @ ${config.ollamaUrl})` : "disabled"}`);
  });

  const shutdown = async (signal: string) => {
    console.log(`${signal} received, shutting down...`);
    server.close();
    await Promise.race([drainEmbeddingQueue(), new Promise((r) => setTimeout(r, 5000))]);
    await mongoose.disconnect();
    process.exit(0);
  };
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));
}

main().catch((err) => {
  console.error("Failed to start Recall API:", err instanceof Error ? err.message : err);
  process.exit(1);
});
