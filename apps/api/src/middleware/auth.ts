import type { RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { config } from "../config";
import { User } from "../models/User";
import { unauthorized } from "../utils/errors";
import { asyncHandler } from "./error";

export const requireAuth: RequestHandler = asyncHandler(async (req, _res, next) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) throw unauthorized();
  const token = header.slice(7).trim();
  let userId: string;
  try {
    const payload = jwt.verify(token, config.jwtSecret, { algorithms: ["HS256"] });
    if (typeof payload === "string" || typeof payload.sub !== "string") throw new Error("bad payload");
    userId = payload.sub;
  } catch {
    throw unauthorized("Invalid or expired token");
  }
  // Reject tokens of users that no longer exist.
  const exists = await User.exists({ _id: userId });
  if (!exists) throw unauthorized("Invalid or expired token");
  req.userId = userId;
  next();
});

export function getUserId(req: { userId?: string }): string {
  if (!req.userId) throw unauthorized();
  return req.userId;
}
