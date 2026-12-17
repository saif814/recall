import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { Resource } from "../../src/models/Resource";
import { User } from "../../src/models/User";

export async function connectTestDb(): Promise<void> {
  const uri = process.env.MONGO_TEST_BASE_URI;
  if (!uri) throw new Error("MONGO_TEST_BASE_URI is not set (global setup did not run)");
  mongoose.set("strictQuery", true);
  await mongoose.connect(uri, { dbName: `recall_test_${randomUUID().replace(/-/g, "")}` });
  await Promise.all([User.init(), Resource.init()]);
}

export async function disconnectTestDb(): Promise<void> {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}

export async function clearCollections(): Promise<void> {
  await Promise.all([User.deleteMany({}), Resource.deleteMany({})]);
}
