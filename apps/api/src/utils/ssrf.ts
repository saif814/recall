import dns from "node:dns";
import net from "node:net";
import { Agent, fetch as undiciFetch } from "undici";
import { config } from "../config";

export class SsrfError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SsrfError";
  }
}

export class FetchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FetchError";
  }
}

// ---------------------------------------------------------------------------
// IP classification
// ---------------------------------------------------------------------------

const V4_BLOCKS: Array<[string, number]> = [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16],
  ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
];

function ipv4ToInt(ip: string): number {
  return ip.split(".").reduce((acc, part) => (acc << 8) + Number(part), 0) >>> 0;
}

function isPrivateV4(ip: string): boolean {
  const n = ipv4ToInt(ip);
  return V4_BLOCKS.some(([base, bits]) => {
    const mask = (0xffffffff << (32 - bits)) >>> 0;
    return ((n & mask) >>> 0) === ((ipv4ToInt(base) & mask) >>> 0);
  });
}

function expandV6(input: string): number[] | null {
  let s = input.split("%")[0]!.toLowerCase();
  const embedded = s.match(/^(.*:)(\d+\.\d+\.\d+\.\d+)$/);
  if (embedded) {
    const n = ipv4ToInt(embedded[2]!);
    s = `${embedded[1]}${((n >>> 16) & 0xffff).toString(16)}:${(n & 0xffff).toString(16)}`;
  }
  const halves = s.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1]!.split(":") : [];
  let groups: string[];
  if (halves.length === 1) {
    if (head.length !== 8) return null;
    groups = head;
  } else {
    const missing = 8 - head.length - tail.length;
    if (missing < 0) return null;
    groups = [...head, ...Array<string>(missing).fill("0"), ...tail];
  }
  const nums = groups.map((g) => parseInt(g, 16));
  return nums.some((n) => Number.isNaN(n)) || nums.length !== 8 ? null : nums;
}

function v4FromGroups(hi: number, lo: number): string {
  return `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;
}

function isPrivateV6(ip: string): boolean {
  const g = expandV6(ip);
  if (!g) return true; // fail closed on anything we cannot parse
  const [g0, g1, g2, g3, g4, g5, g6, g7] = g as [number, number, number, number, number, number, number, number];
  if (g.slice(0, 6).every((x) => x === 0)) return true; // ::, ::1, IPv4-compatible
  if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0xffff) return isPrivateV4(v4FromGroups(g6, g7)); // IPv4-mapped
  if ((g0 & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
  if ((g0 & 0xffc0) === 0xfe80) return true; // fe80::/10 link local
  if ((g0 & 0xff00) === 0xff00) return true; // multicast
  if (g0 === 0x64 && g1 === 0xff9b) return true; // NAT64
  if (g0 === 0x2001 && g1 === 0x0db8) return true; // documentation
  if (g0 === 0x2002) return isPrivateV4(v4FromGroups(g1, g2)); // 6to4
  return false;
}

export function isPrivateIp(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) return isPrivateV4(ip);
  if (version === 6) return isPrivateV6(ip);
  return true;
}

// ---------------------------------------------------------------------------
// URL validation
// ---------------------------------------------------------------------------

const BLOCKED_HOST_SUFFIXES = [".localhost", ".local", ".internal", ".localdomain", ".lan", ".home.arpa"];

/**
 * Validates the scheme and host of a URL before any request is made. Hostnames are additionally
 * checked at connect time (see `safeLookup`), which defeats DNS rebinding.
 */
export function assertSafeUrl(raw: string, allowPrivate = config.allowPrivateUrls): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new SsrfError("Invalid URL");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new SsrfError("Only http(s) URLs are allowed");
  if (url.username || url.password) throw new SsrfError("URLs with credentials are not allowed");
  if (allowPrivate) return url;

  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!host) throw new SsrfError("Missing host");
  if (host === "localhost" || BLOCKED_HOST_SUFFIXES.some((s) => host.endsWith(s))) {
    throw new SsrfError("Host is not allowed");
  }
  if (net.isIP(host) && isPrivateIp(host)) throw new SsrfError("Address is not allowed");
  return url;
}

// ---------------------------------------------------------------------------
// Safe fetching
// ---------------------------------------------------------------------------

function safeLookup(hostname: string, options: any, callback: any): void {
  const opts = typeof options === "object" && options ? options : {};
  dns.lookup(hostname, { ...opts, all: true }, (err, addresses) => {
    if (err) return callback(err);
    const list = addresses as unknown as dns.LookupAddress[];
    if (!list.length) return callback(new Error(`No address for ${hostname}`));
    const blocked = list.find((a) => isPrivateIp(a.address));
    if (blocked) return callback(new SsrfError(`Blocked address ${blocked.address}`));
    if (opts.all) return callback(null, list);
    return callback(null, list[0]!.address, list[0]!.family);
  });
}

let protectedAgent: Agent | undefined;
let permissiveAgent: Agent | undefined;

function getAgent(allowPrivate: boolean): Agent {
  if (allowPrivate) return (permissiveAgent ??= new Agent({ connect: { timeout: 8000 } }));
  return (protectedAgent ??= new Agent({ connect: { timeout: 8000, lookup: safeLookup } as any }));
}

const MAX_REDIRECTS = 5;

export interface FetchedPage {
  finalUrl: string;
  html: string;
  truncated: boolean;
}

function decodeBody(bytes: Uint8Array, contentType: string): string {
  const charset = /charset=["']?([\w-]+)/i.exec(contentType)?.[1];
  if (charset) {
    try {
      return new TextDecoder(charset).decode(bytes);
    } catch {
      /* fall through to UTF-8 */
    }
  }
  return new TextDecoder("utf-8").decode(bytes);
}

/**
 * Fetches an HTML page with SSRF protection: every redirect hop is re-validated, connections to
 * private addresses are refused at DNS-resolution time, the response size and time are capped, and
 * only HTML content types are accepted.
 */
export async function fetchHtml(rawUrl: string): Promise<FetchedPage> {
  const allowPrivate = config.allowPrivateUrls;
  const dispatcher = getAgent(allowPrivate);
  let current = rawUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const url = assertSafeUrl(current, allowPrivate);
    let res: Awaited<ReturnType<typeof undiciFetch>>;
    try {
      res = await undiciFetch(url, {
        redirect: "manual",
        dispatcher,
        signal: AbortSignal.timeout(config.fetchTimeoutMs),
        headers: {
          "user-agent": "RecallBot/0.1 (personal bookmark metadata fetcher)",
          accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1",
          "accept-language": "en",
        },
      });
    } catch (err) {
      const cause = (err as { cause?: unknown })?.cause;
      if (err instanceof SsrfError) throw err;
      if (cause instanceof SsrfError) throw cause;
      if ((err as Error)?.name === "TimeoutError" || (err as Error)?.name === "AbortError") throw new FetchError("Request timed out");
      throw new FetchError(`Could not reach the page (${(cause as Error)?.message ?? (err as Error)?.message ?? "network error"})`);
    }

    const location = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && location) {
      await res.body?.cancel().catch(() => undefined);
      current = new URL(location, url).toString();
      continue;
    }
    if (!res.ok) {
      await res.body?.cancel().catch(() => undefined);
      throw new FetchError(`The page responded with HTTP ${res.status}`);
    }
    const contentType = res.headers.get("content-type") ?? "";
    if (!/text\/html|application\/xhtml\+xml/i.test(contentType)) {
      await res.body?.cancel().catch(() => undefined);
      throw new FetchError("The URL does not point to an HTML page");
    }

    const chunks: Uint8Array[] = [];
    let size = 0;
    let truncated = false;
    for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
      size += chunk.byteLength;
      if (size > config.maxFetchBytes) {
        const keep = chunk.byteLength - (size - config.maxFetchBytes);
        if (keep > 0) chunks.push(chunk.subarray(0, keep));
        truncated = true;
        break;
      }
      chunks.push(chunk);
    }
    const bytes = new Uint8Array(chunks.reduce((n, c) => n + c.byteLength, 0));
    let offset = 0;
    for (const c of chunks) {
      bytes.set(c, offset);
      offset += c.byteLength;
    }
    return { finalUrl: url.toString(), html: decodeBody(bytes, contentType), truncated };
  }
  throw new FetchError("Too many redirects");
}
