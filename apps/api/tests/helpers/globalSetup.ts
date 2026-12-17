import { MongoMemoryServer } from "mongodb-memory-server";

let mongod: MongoMemoryServer | undefined;

/**
 * Starts one in-memory MongoDB for the whole test run (downloads a mongod binary on first use).
 * To use an existing MongoDB instead, set TEST_MONGODB_URI (for example mongodb://127.0.0.1:27017).
 * Each test file gets its own database, so files can run in parallel.
 */
export default async function setup() {
  if (process.env.TEST_MONGODB_URI) {
    process.env.MONGO_TEST_BASE_URI = process.env.TEST_MONGODB_URI;
    return;
  }
  mongod = await MongoMemoryServer.create();
  process.env.MONGO_TEST_BASE_URI = mongod.getUri();
  return async () => {
    await mongod?.stop();
  };
}
