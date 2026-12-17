import type { Request, Response } from "express";
import { loginSchema, registerSchema } from "@recall/shared";
import * as authService from "../services/auth.service";
import { getUserId } from "../middleware/auth";

export async function register(req: Request, res: Response) {
  const input = registerSchema.parse(req.body);
  res.status(201).json(await authService.register(input));
}

export async function login(req: Request, res: Response) {
  const input = loginSchema.parse(req.body);
  res.json(await authService.login(input));
}

export async function me(req: Request, res: Response) {
  res.json({ user: await authService.getUser(getUserId(req)) });
}

/** Tokens are stateless; logout is acknowledged here and the client discards its token. */
export function logout(_req: Request, res: Response) {
  res.status(204).end();
}
