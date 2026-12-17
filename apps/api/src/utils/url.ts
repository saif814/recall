import type { ContentType } from "@recall/shared";
import { badRequest } from "./errors";

export interface NormalizedUrl {
  /** URL to store and display (credentials removed). */
  url: string;
  /** Canonical key used to detect duplicates. */
  urlKey: string;
  domain: string;
  parsed: URL;
}

const TRACKING_PARAMS = /^(utm_[a-z]+|fbclid|gclid|mc_cid|mc_eid|igshid)$/i;

export function normalizeUrl(raw: string): NormalizedUrl {
  let parsed: URL;
  try {
    parsed = new URL(raw.trim());
  } catch {
    throw badRequest("Invalid URL");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw badRequest("Only http(s) URLs are supported");
  parsed.username = "";
  parsed.password = "";

  const domain = parsed.hostname.replace(/^www\./i, "").toLowerCase();

  const keyUrl = new URL(parsed.toString());
  keyUrl.hash = "";
  for (const key of Array.from(keyUrl.searchParams.keys())) {
    if (TRACKING_PARAMS.test(key)) keyUrl.searchParams.delete(key);
  }
  keyUrl.searchParams.sort();
  const host = keyUrl.host.replace(/^www\./i, "").toLowerCase();
  const path = keyUrl.pathname.length > 1 ? keyUrl.pathname.replace(/\/+$/, "") : "";
  const urlKey = `${host}${path}${keyUrl.search}`;

  return { url: parsed.toString(), urlKey, domain, parsed };
}

const GITHUB_RESERVED = new Set([
  "topics", "settings", "orgs", "marketplace", "features", "pricing", "explore", "notifications",
  "login", "signup", "sponsors", "about", "collections", "trending", "search", "pulls", "issues",
]);

export function detectContentType(url: URL): ContentType {
  const host = url.hostname.replace(/^www\./i, "").toLowerCase();
  if (host === "youtube.com" || host === "m.youtube.com" || host === "music.youtube.com" || host === "youtu.be" || host === "vimeo.com") {
    return "video";
  }
  if (host === "github.com") {
    const [owner, repo] = url.pathname.split("/").filter(Boolean);
    if (owner && repo && !GITHUB_RESERVED.has(owner.toLowerCase())) return "repository";
  }
  return "website";
}
