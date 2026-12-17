import { LIMITS } from "./constants";

/** Tags are lowercase, start with a letter/digit and may contain . _ + # - after that. */
export const TAG_REGEX = /^[a-z0-9][a-z0-9._+#-]{0,39}$/;

export function normalizeTag(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, "-").replace(/^#+/, "");
}

export function isValidTag(tag: string): boolean {
  return TAG_REGEX.test(tag);
}

/** Normalizes, drops invalid values and removes duplicates while preserving order. */
export function normalizeTags(raw: string[]): string[] {
  const out: string[] = [];
  for (const item of raw) {
    const tag = normalizeTag(item);
    if (isValidTag(tag) && !out.includes(tag)) out.push(tag);
    if (out.length >= LIMITS.tagsPerResource) break;
  }
  return out;
}
