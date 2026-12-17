import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app";
import { config } from "../src/config";
import { Resource } from "../src/models/Resource";
import { embeddings } from "../src/services/embedding.service";
import { drainEmbeddingQueue } from "../src/services/embeddingQueue";
import { bearer, htmlPage, registerUser, startFixtureServer } from "./helpers/app";
import { clearCollections, connectTestDb, disconnectTestDb } from "./helpers/db";

const app = createApp();
let fixture: Awaited<ReturnType<typeof startFixtureServer>>;
let token: string;

beforeAll(async () => {
  await connectTestDb();
  fixture = await startFixtureServer({
    "/mongo": htmlPage({
      title: "Optimizing MongoDB Query Performance",
      description: "A practical guide to speeding up database lookups",
      ogType: "article",
      body: "Create compound indexes, run explain on slow queries and avoid collection scans in MongoDB.",
    }),
    "/hooks": htmlPage({
      title: "A Complete Guide to React Hooks",
      description: "useState, useEffect and custom hooks explained",
      body: "Hooks let function components keep state. Some teams pair them with a backend such as mongodb.",
    }),
    "/aggregation": htmlPage({
      title: "MongoDB Aggregation Guide",
      description: "Pipelines for reporting",
      body: "Stages like $match and $group transform documents.",
    }),
    "/pasta": htmlPage({ title: "Weeknight Pasta", description: "Quick dinner recipe", body: "Boil water, add salt, cook the spaghetti until al dente." }),
  });
});
afterAll(async () => {
  await fixture.close();
  await disconnectTestDb();
});

beforeEach(async () => {
  await clearCollections();
  ({ token } = await registerUser(app));
});
afterEach(() => {
  vi.restoreAllMocks();
  config.embeddingsEnabled = false;
  embeddings.resetCache();
});

const save = (body: object, t = token) => request(app).post("/api/resources").set(bearer(t)).send(body);
const find = async (q: string, extra = "", t = token) =>
  (await request(app).get(`/api/search?q=${encodeURIComponent(q)}${extra}`).set(bearer(t))).body;

async function seedLibrary() {
  await save({ url: `${fixture.baseUrl}/mongo`, tags: ["databases", "performance"] });
  await save({ url: `${fixture.baseUrl}/hooks`, tags: ["react", "reference-docs"] });
  await save({ url: `${fixture.baseUrl}/aggregation`, tags: ["databases"] });
  await save({ url: `${fixture.baseUrl}/pasta`, tags: ["cooking"] });
  await save({ url: "https://github.com/vercel/next.js", title: "Next.js framework", extract: false, tags: ["react"] });
}

describe("keyword search", () => {
  beforeEach(seedLibrary);

  it("finds an exact title match first", async () => {
    const body = await find("Optimizing MongoDB Query Performance");
    expect(body.results[0].title).toBe("Optimizing MongoDB Query Performance");
    expect(body.results[0].matchTypes).toContain("exact");
    expect(body.results[0].matchType).toBe("exact");
  });

  it("matches words that only occur in the extracted text and shows an excerpt", async () => {
    const body = await find("compound indexes");
    expect(body.results[0].title).toBe("Optimizing MongoDB Query Performance");
    expect(body.results[0].matchTypes).toContain("keyword");
    expect(body.results[0].excerpt.toLowerCase()).toContain("compound");
    expect(body.results[0]).toEqual(expect.objectContaining({ domain: "127.0.0.1", tags: ["databases", "performance"], score: expect.any(Number) }));
    expect(body.results[0].createdAt).toEqual(expect.any(String));
  });

  it("supports partial matching", async () => {
    const body = await find("mong");
    const titles = body.results.map((r: any) => r.title);
    expect(titles).toContain("Optimizing MongoDB Query Performance");
    expect(titles).toContain("MongoDB Aggregation Guide");
    expect(body.results[0].matchTypes).toContain("partial");
  });

  it("matches tags", async () => {
    const body = await find("reference-docs");
    expect(body.results[0].title).toBe("A Complete Guide to React Hooks");
    expect(body.results[0].matchTypes).toContain("tag");
  });

  it("matches domains", async () => {
    const body = await find("github");
    expect(body.results[0].title).toBe("Next.js framework");
    expect(body.results[0].matchTypes).toContain("domain");
  });

  it("ranks title matches above body-only mentions", async () => {
    const body = await find("mongodb");
    const titles = body.results.map((r: any) => r.title);
    expect(titles.indexOf("MongoDB Aggregation Guide")).toBeLessThan(titles.indexOf("A Complete Guide to React Hooks"));
    expect(titles.indexOf("Optimizing MongoDB Query Performance")).toBeLessThan(titles.indexOf("A Complete Guide to React Hooks"));
    const scores = body.results.map((r: any) => r.score);
    expect([...scores].sort((a, b) => b - a)).toEqual(scores);
  });

  it("retrieves a resource from a natural-language description (keyword baseline)", async () => {
    const body = await find("That article about making MongoDB database queries faster");
    expect(body.results[0].title).toBe("Optimizing MongoDB Query Performance");
  });

  it("returns nothing for unrelated queries", async () => {
    expect((await find("kubernetes")).results).toEqual([]);
  });

  it("filters by type and tag, and paginates", async () => {
    expect((await find("guide", "&type=repository")).results).toEqual([]);
    expect((await find("next", "&type=repository")).results.map((r: any) => r.title)).toEqual(["Next.js framework"]);
    const tagged = (await find("guide", "&tag=databases")).results.map((r: any) => r.title);
    expect(tagged[0]).toBe("MongoDB Aggregation Guide");
    expect(tagged).not.toContain("A Complete Guide to React Hooks");
    const p1 = await find("guide", "&limit=1&page=1");
    const p2 = await find("guide", "&limit=1&page=2");
    expect(p1.results).toHaveLength(1);
    expect(p2.results).toHaveLength(1);
    expect(p1.results[0].id).not.toBe(p2.results[0].id);
    expect(p1.total).toBeGreaterThanOrEqual(3);
  });

  it("validates the query", async () => {
    const res = await request(app).get("/api/search?q=%20%20").set(bearer(token));
    expect(res.status).toBe(400);
  });

  it("works with regex metacharacters in the query", async () => {
    const res = await request(app).get(`/api/search?q=${encodeURIComponent("(.*[")}`).set(bearer(token));
    expect(res.status).toBe(200);
  });

  it("reports that semantic search is not used when disabled", async () => {
    const body = await find("mongodb");
    expect(body.semantic.used).toBe(false);
    expect(typeof body.semantic.reason).toBe("string");
    const forced = await find("mongodb", "&mode=semantic");
    expect(forced.results.length).toBeGreaterThan(0); // graceful fallback to keyword results
    expect(forced.semantic.reason).toMatch(/keyword results/);
  });
});

describe("semantic search (embedding provider stubbed)", () => {
  it("retrieves resources by vector similarity even without keyword overlap", async () => {
    const a = (await save({ url: "https://example.com/a", title: "Zebra stripes", extract: false })).body.resource.id;
    const b = (await save({ url: "https://example.com/b", title: "Quantum chromodynamics", extract: false })).body.resource.id;
    const c = (await save({ url: "https://example.com/c", title: "Okapi habitat", extract: false })).body.resource.id;
    const mark = (id: string, embedding: number[]) =>
      Resource.updateOne({ _id: id }, { $set: { embedding, embeddingModel: config.embeddingModel, embeddingStatus: "ready" } });
    await mark(a, [1, 0, 0]);
    await mark(b, [0, 1, 0]);
    await mark(c, [0.9, 0.1, 0].map((x) => x / Math.hypot(0.9, 0.1)));

    config.embeddingsEnabled = true;
    vi.spyOn(embeddings, "isAvailable").mockResolvedValue(true);
    const embed = vi.spyOn(embeddings, "embed").mockResolvedValue([1, 0, 0]);

    const body = await find("striped african animals");
    expect(embed).toHaveBeenCalledWith("striped african animals", "query");
    expect(body.semantic).toMatchObject({ requested: true, used: true });
    const titles = body.results.map((r: any) => r.title);
    expect(titles).toEqual(["Zebra stripes", "Okapi habitat"]);
    expect(body.results[0].matchTypes).toContain("semantic");
    expect(body.results[0].score).toBeGreaterThan(body.results[1].score);
  });

  it("falls back to keyword results when the provider throws", async () => {
    await save({ url: "https://example.com/a", title: "Zebra stripes", extract: false });
    config.embeddingsEnabled = true;
    vi.spyOn(embeddings, "isAvailable").mockResolvedValue(true);
    vi.spyOn(embeddings, "embed").mockRejectedValue(new Error("boom"));
    const body = await find("zebra");
    expect(body.semantic.used).toBe(false);
    expect(body.semantic.reason).toMatch(/boom/);
    expect(body.results[0].title).toBe("Zebra stripes");
  });

  it("reindex generates and stores embeddings in the background", async () => {
    const id = (await save({ url: "https://example.com/a", title: "Zebra stripes", extract: false })).body.resource.id;
    config.embeddingsEnabled = true;
    vi.spyOn(embeddings, "isAvailable").mockResolvedValue(true);
    vi.spyOn(embeddings, "embed").mockResolvedValue([0.6, 0.8, 0]);

    const res = await request(app).post("/api/search/reindex").set(bearer(token));
    expect(res.status).toBe(202);
    expect(res.body.queued).toBeGreaterThanOrEqual(1);
    await drainEmbeddingQueue();

    const doc = await Resource.findById(id).select("+embedding");
    expect(doc?.embeddingStatus).toBe("ready");
    expect(Array.from(doc?.embedding ?? [])).toEqual([0.6, 0.8, 0]);
    expect(doc?.embeddingModel).toBe(config.embeddingModel);
  });

  it("reindex refuses when semantic search is disabled", async () => {
    const res = await request(app).post("/api/search/reindex").set(bearer(token));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("SEMANTIC_DISABLED");
  });

  it("status endpoint reports counts without Ollama", async () => {
    await save({ url: "https://example.com/a", title: "A", extract: false });
    const res = await request(app).get("/api/search/status").set(bearer(token));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ semanticEnabled: false, total: 1, embedded: 0, model: config.embeddingModel });
  });
});
