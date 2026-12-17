export {};
/**
 * Starts the API against a throw-away in-memory MongoDB for Playwright end-to-end tests.
 * Usage: npm run e2e:server -w @recall/api   (port 4010)
 */
process.env.NODE_ENV = "development";
process.env.JWT_SECRET ||= "e2e-secret-e2e-secret-e2e-secret-123456";
process.env.BCRYPT_ROUNDS ||= "4";
process.env.RATE_LIMIT_ENABLED = "false";
process.env.ALLOW_PRIVATE_URLS = "true"; // the e2e fixture page lives on 127.0.0.1
process.env.EMBEDDINGS_ENABLED = "false";
process.env.CORS_ORIGINS = "http://localhost:5180,http://127.0.0.1:5180";
process.env.PORT = process.env.E2E_API_PORT ?? "4010";

const { MongoMemoryServer } = await import("mongodb-memory-server");
const mongod = await MongoMemoryServer.create();
process.env.MONGODB_URI = `${mongod.getUri()}recall_e2e`;

const { connectDb } = await import("./../src/db");
const { createApp } = await import("./../src/app");
const { config } = await import("./../src/config");

await connectDb(config.mongodbUri);
const server = createApp().listen(config.port, () => console.log(`[e2e] API ready on http://localhost:${config.port}`));

const stop = async () => {
  server.close();
  await mongod.stop();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
