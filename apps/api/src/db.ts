import mongoose from "mongoose";
import { User } from "./models/User";
import { Resource } from "./models/Resource";

export async function connectDb(uri: string): Promise<void> {
  mongoose.set("strictQuery", true);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 15_000 });
  // Build indexes (unique email, partial unique url key, compound text index) before serving traffic.
  await Promise.all([User.init(), Resource.init()]);
}

export async function disconnectDb(): Promise<void> {
  await mongoose.disconnect();
}
