import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import type { AuthResponse, LoginInput, RegisterInput, UserDTO } from "@recall/shared";
import { config } from "../config";
import { User } from "../models/User";
import { conflict, unauthorized } from "../utils/errors";

function toDto(user: { _id: unknown; email: string; createdAt?: Date }): UserDTO {
  return { id: String(user._id), email: user.email, createdAt: (user.createdAt ?? new Date()).toISOString() };
}

export function signToken(userId: string): string {
  return jwt.sign({}, config.jwtSecret, {
    subject: userId,
    algorithm: "HS256",
    expiresIn: config.jwtExpiresIn as jwt.SignOptions["expiresIn"],
  });
}

let dummyHash: string | undefined;
/** Compared against when the email is unknown so response time does not reveal which emails exist. */
function getDummyHash(): string {
  return (dummyHash ??= bcrypt.hashSync("recall-dummy-password", config.bcryptRounds));
}

export async function register(input: RegisterInput): Promise<AuthResponse> {
  const existing = await User.exists({ email: input.email });
  if (existing) throw conflict("EMAIL_TAKEN", "An account with this email already exists");
  const passwordHash = await bcrypt.hash(input.password, config.bcryptRounds);
  let user;
  try {
    user = await User.create({ email: input.email, passwordHash });
  } catch (err) {
    if ((err as { code?: number }).code === 11000) throw conflict("EMAIL_TAKEN", "An account with this email already exists");
    throw err;
  }
  return { token: signToken(String(user._id)), user: toDto(user) };
}

export async function login(input: LoginInput): Promise<AuthResponse> {
  const user = await User.findOne({ email: input.email }).select("+passwordHash");
  const ok = await bcrypt.compare(input.password, user?.passwordHash ?? getDummyHash());
  if (!user || !ok) throw unauthorized("Invalid email or password");
  return { token: signToken(String(user._id)), user: toDto(user) };
}

export async function getUser(userId: string): Promise<UserDTO> {
  const user = await User.findById(userId);
  if (!user) throw unauthorized();
  return toDto(user);
}
