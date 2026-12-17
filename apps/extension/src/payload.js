// Pure helpers (no chrome.* APIs) so they can be unit tested with Vitest.

export const LIMITS = { title: 300, selectedText: 20000, tags: 20, tagLength: 40 };
const TAG_REGEX = /^[a-z0-9][a-z0-9._+#-]{0,39}$/;

export class PayloadError extends Error {
  constructor(message) {
    super(message);
    this.name = "PayloadError";
  }
}

export function normalizeTag(raw) {
  return String(raw).trim().toLowerCase().replace(/\s+/g, "-").replace(/^#+/, "");
}

/** "Foo, bar baz,#qux" -> ["foo", "bar-baz", "qux"]. Invalid tags throw. */
export function parseTags(input) {
  const tags = [];
  for (const part of String(input ?? "").split(",")) {
    const tag = normalizeTag(part);
    if (!tag) continue;
    if (!TAG_REGEX.test(tag)) throw new PayloadError(`Invalid tag "${part.trim()}". Use letters, numbers and . _ + # -`);
    if (!tags.includes(tag)) tags.push(tag);
  }
  if (tags.length > LIMITS.tags) throw new PayloadError(`At most ${LIMITS.tags} tags are allowed`);
  return tags;
}

export function isHttpUrl(value) {
  try {
    const u = new URL(value);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Builds the body for POST /api/resources.
 * @param {{url: string, title?: string, selectedText?: string, tags?: string[] | string, mode: "page" | "selection"}} input
 */
export function buildPayload(input) {
  const url = String(input?.url ?? "").trim();
  if (!isHttpUrl(url)) throw new PayloadError("Only http(s) pages can be saved");
  const tags = Array.isArray(input.tags) ? input.tags.map(normalizeTag).filter(Boolean) : parseTags(input.tags);
  for (const t of tags) if (!TAG_REGEX.test(t)) throw new PayloadError(`Invalid tag "${t}"`);

  const payload = { url, tags: Array.from(new Set(tags)) };
  const title = String(input.title ?? "").trim().slice(0, LIMITS.title);
  if (title) payload.title = title;

  if (input.mode === "selection") {
    const selected = String(input.selectedText ?? "").trim();
    if (!selected) throw new PayloadError("Select some text on the page first");
    payload.selectedText = selected.slice(0, LIMITS.selectedText);
  }
  return payload;
}

/** Accepts the API origin only (no path). Plain http is allowed for localhost only. */
export function normalizeBaseUrl(input) {
  let u;
  try {
    u = new URL(String(input).trim());
  } catch {
    throw new PayloadError("Enter a valid URL such as http://localhost:4000");
  }
  const local = u.hostname === "localhost" || u.hostname === "127.0.0.1";
  if (u.protocol !== "https:" && !(u.protocol === "http:" && local)) {
    throw new PayloadError("Use https:// (http:// is only allowed for localhost)");
  }
  return u.origin;
}
