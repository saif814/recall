import type { TagCount } from "@recall/shared";
import { Resource } from "../models/Resource";
import { oid } from "./resource.service";
import { notFound } from "../utils/errors";

export async function listTags(userId: string): Promise<TagCount[]> {
  const rows = await Resource.aggregate<{ _id: string; count: number }>([
    { $match: { userId: oid(userId) } },
    { $unwind: "$tags" },
    { $group: { _id: "$tags", count: { $sum: 1 } } },
    { $sort: { count: -1, _id: 1 } },
  ]);
  return rows.map((r) => ({ tag: r._id, count: r.count }));
}

/** Renames a tag on all of the user's resources. Renaming onto an existing tag merges them. */
export async function renameTag(userId: string, from: string, to: string): Promise<number> {
  const scope = { userId: oid(userId), tags: from };
  const matched = await Resource.countDocuments(scope);
  if (matched === 0) throw notFound("Tag not found");
  if (from === to) return matched;
  // $addToSet and $pull cannot target the same path in one update, hence two steps.
  await Resource.updateMany(scope, { $addToSet: { tags: to } });
  await Resource.updateMany(scope, { $pull: { tags: from } });
  return matched;
}

export async function deleteTag(userId: string, tag: string): Promise<number> {
  const result = await Resource.updateMany({ userId: oid(userId), tags: tag }, { $pull: { tags: tag } });
  if (result.matchedCount === 0) throw notFound("Tag not found");
  return result.modifiedCount;
}
