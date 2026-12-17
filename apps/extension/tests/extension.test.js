import { describe, expect, it, vi } from "vitest";
import { ApiError, createApiClient } from "../src/api.js";
import { PayloadError, buildPayload, normalizeBaseUrl, parseTags } from "../src/payload.js";

describe("parseTags", () => {
  it("normalizes, deduplicates and splits on commas", () => {
    expect(parseTags("Foo, bar baz, #qux, foo")).toEqual(["foo", "bar-baz", "qux"]);
    expect(parseTags("")).toEqual([]);
    expect(parseTags(undefined)).toEqual([]);
  });
  it("rejects invalid tags and too many tags", () => {
    expect(() => parseTags("ok, bad/slash")).toThrow(PayloadError);
    expect(() => parseTags(Array.from({ length: 21 }, (_, i) => `t${i}`).join(","))).toThrow(/At most/);
  });
});

describe("buildPayload", () => {
  it("builds a page payload", () => {
    expect(buildPayload({ url: "https://example.com/a", title: "  Title  ", tags: "A, b", mode: "page" })).toEqual({
      url: "https://example.com/a",
      title: "Title",
      tags: ["a", "b"],
    });
  });
  it("includes selected text in selection mode", () => {
    const p = buildPayload({ url: "https://example.com", title: "T", selectedText: " hello ", tags: [], mode: "selection" });
    expect(p).toMatchObject({ selectedText: "hello", tags: [] });
  });
  it("requires selected text for selections and omits it for pages", () => {
    expect(() => buildPayload({ url: "https://example.com", selectedText: "  ", mode: "selection" })).toThrow(/Select some text/);
    expect(buildPayload({ url: "https://example.com", selectedText: "ignored", mode: "page" })).not.toHaveProperty("selectedText");
  });
  it("rejects non-http urls", () => {
    for (const url of ["chrome://extensions", "javascript:alert(1)", "file:///x", "", "nope"]) {
      expect(() => buildPayload({ url, mode: "page" }), url).toThrow(PayloadError);
    }
  });
  it("truncates oversized selections and titles", () => {
    const p = buildPayload({ url: "https://e.com", title: "t".repeat(500), selectedText: "x".repeat(30000), mode: "selection" });
    expect(p.title).toHaveLength(300);
    expect(p.selectedText).toHaveLength(20000);
  });
});

describe("normalizeBaseUrl", () => {
  it("returns the origin and allows http only for localhost", () => {
    expect(normalizeBaseUrl("http://localhost:4000/")).toBe("http://localhost:4000");
    expect(normalizeBaseUrl("https://api.example.com/some/path")).toBe("https://api.example.com");
    expect(() => normalizeBaseUrl("http://api.example.com")).toThrow(PayloadError);
    expect(() => normalizeBaseUrl("not a url")).toThrow(PayloadError);
  });
});

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const make = (fetchImpl, token = "tok") => createApiClient({ baseUrl: "http://localhost:4000", getToken: () => token, fetchImpl });

describe("api client", () => {
  it("sends authenticated capture requests and returns the response", async () => {
    const fetchImpl = vi.fn(async () => json(201, { resource: { id: "1" }, extraction: { status: "ok" } }));
    const res = await make(fetchImpl).saveResource({ url: "https://e.com", tags: [] });
    expect(res.resource.id).toBe("1");
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("http://localhost:4000/api/resources");
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toBe("Bearer tok");
    expect(JSON.parse(init.body)).toEqual({ url: "https://e.com", tags: [] });
  });

  it("refuses to call the API without a token", async () => {
    const fetchImpl = vi.fn();
    await expect(make(fetchImpl, "").saveResource({ url: "https://e.com" })).rejects.toMatchObject({ kind: "unauthorized" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("maps network failures", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    await expect(make(fetchImpl).saveResource({ url: "https://e.com" })).rejects.toMatchObject({ kind: "network" });
  });

  it("maps timeouts", async () => {
    const fetchImpl = vi.fn(async () => {
      throw Object.assign(new Error("t"), { name: "TimeoutError" });
    });
    await expect(make(fetchImpl).saveResource({ url: "https://e.com" })).rejects.toThrow(/too long/);
  });

  it("maps 401, 409 duplicate, 400 validation, 429 and 500", async () => {
    const run = (status, body) => make(vi.fn(async () => json(status, body))).saveResource({ url: "https://e.com" });
    await expect(run(401, { error: { message: "x" } })).rejects.toMatchObject({ kind: "unauthorized", status: 401 });
    await expect(run(409, { error: { code: "DUPLICATE_RESOURCE", message: "dup", details: { id: "abc" } } })).rejects.toMatchObject({ kind: "duplicate", details: { id: "abc" } });
    await expect(run(400, { error: { message: "bad", details: [{ message: "Invalid tag" }] } })).rejects.toMatchObject({ kind: "validation", message: "Invalid tag" });
    await expect(run(429, { error: { message: "slow down" } })).rejects.toMatchObject({ kind: "rate_limited" });
    await expect(run(500, { error: { message: "boom" } })).rejects.toMatchObject({ kind: "server", message: "boom" });
    await expect(make(vi.fn(async () => new Response("<html>", { status: 502 }))).saveResource({})).rejects.toBeInstanceOf(ApiError);
  });

  it("logs in without an Authorization header", async () => {
    const fetchImpl = vi.fn(async () => json(200, { token: "t", user: { email: "a@b.co" } }));
    const res = await make(fetchImpl, "").login("a@b.co", "pw");
    expect(res.token).toBe("t");
    expect(fetchImpl.mock.calls[0][1].headers.Authorization).toBeUndefined();
  });
});
