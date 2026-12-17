import type { Request, Response } from "express";
import { renameTagSchema, tagSchema } from "@recall/shared";
import { getUserId } from "../middleware/auth";
import * as tags from "../services/tag.service";

export async function list(req: Request, res: Response) {
  res.json({ tags: await tags.listTags(getUserId(req)) });
}

export async function rename(req: Request, res: Response) {
  const from = tagSchema.parse(String(req.params.tag));
  const { name } = renameTagSchema.parse(req.body);
  const updated = await tags.renameTag(getUserId(req), from, name);
  res.json({ updated, tag: name });
}

export async function remove(req: Request, res: Response) {
  const tag = tagSchema.parse(String(req.params.tag));
  const updated = await tags.deleteTag(getUserId(req), tag);
  res.json({ updated });
}
