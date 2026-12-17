import type { Request, Response } from "express";
import { createResourceSchema, listQuerySchema, updateResourceSchema } from "@recall/shared";
import { getUserId } from "../middleware/auth";
import * as resources from "../services/resource.service";

export async function create(req: Request, res: Response) {
  const input = createResourceSchema.parse(req.body);
  const result = await resources.createResource(getUserId(req), input);
  res.status(201).json(result);
}

export async function list(req: Request, res: Response) {
  const query = listQuerySchema.parse(req.query);
  res.json(await resources.listResources(getUserId(req), query));
}

export async function stats(req: Request, res: Response) {
  res.json(await resources.getStats(getUserId(req)));
}

export async function get(req: Request, res: Response) {
  res.json({ resource: await resources.getResource(getUserId(req), String(req.params.id)) });
}

export async function update(req: Request, res: Response) {
  const input = updateResourceSchema.parse(req.body);
  res.json({ resource: await resources.updateResource(getUserId(req), String(req.params.id), input) });
}

export async function remove(req: Request, res: Response) {
  await resources.deleteResource(getUserId(req), String(req.params.id));
  res.status(204).end();
}
