import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: {
    alias: { "@recall/shared": fileURLToPath(new URL("../../packages/shared/src/index.ts", import.meta.url)) },
  },
  test: {
    environment: "node",
    globalSetup: ["./tests/helpers/globalSetup.ts"],
    testTimeout: 30_000,
    hookTimeout: 120_000, // first run downloads a MongoDB binary
    env: {
      NODE_ENV: "test",
      JWT_SECRET: "test-secret-test-secret-test-secret-123456",
      BCRYPT_ROUNDS: "4",
      RATE_LIMIT_ENABLED: "false",
      ALLOW_PRIVATE_URLS: "true",
      EMBEDDINGS_ENABLED: "false",
      CORS_ORIGINS: "http://localhost:5173",
    },
  },
});
