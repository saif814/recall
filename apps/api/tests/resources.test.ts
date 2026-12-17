import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { config } from "../src/config";
import { Resource } from "../src/models/Resource";
import { bearer, htmlPage, registerUser, startFixtureServer } from "./helpers/app";
import { clearCollections, connectTestDb, disconnectTestDb } from "./helpers/db";

const app = createApp();
let fixture: Awaited<ReturnType<typeof startFixtureServer>>;

beforeAll(async () => {
  await connectTestDb();
  fixture = await startFixtureServer({
    "/article": htmlPage({
      title: "Optimizing MongoDB Query Performance",
      description: "How to make database queries faster",
      ogType: "article",
      image: "/img/cover.png",
      body: "Use compound indexes and explain to analyze slow queries.",
    }),
    "/plain": htmlPage({ title: "A plain page", body: "Nothing special here." }),
    "/xss": { body: `<html><head><title>Hello &lt;b&gt;world&lt;/b&gt; <script>alert(1)</script></title></head><body><p>x</p></body></html>` },
    "/json": { type: "application/json", body: "{}" },
    "/redirect": { status: 302, headers: { location: "/article" }, body: "" },
  });
});
afterAll(async () => {
  await fixture.close();
  await disconnectTestDb();
});
beforeEach(clearCollections);
afterEach(() => {
  config.allowPrivateUrls = true;
});

const post = (token: string, body: object) => request(app).post("/api/resources").set(bearer(token)).send(body);

describe("creating resources", () => {
  it("saves a webpage and extracts its metadata", async () => {
    const { token } = await registerUser(app);
    const res = await post(token, { url: `${fixture.baseUrl}/article`, tags: ["MongoDB", "perf"] });
    expect(res.status).toBe(201);
    expect(res.body.extraction.status).toBe("ok");
    const r = res.body.resource;
    expect(r.title).toBe("Optimizing MongoDB Query Performance");
    expect(r.description).toBe("How to make database queries faster");
    expect(r.contentType).toBe("article");
    expect(r.tags).toEqual(["mongodb", "perf"]);
    expect(r.thumbnail).toBe(`${fixture.baseUrl}/img/cover.png`);
    expect(r.extractedText).toContain("compound indexes");
    expect(r.extractedText).not.toContain("Copyright footer");
    expect(r.extractedText).not.toContain("evil");
    expect(r.domain).toBe("127.0.0.1");
  });

  it("strips markup from page titles", async () => {
    const { token } = await registerUser(app);
    const res = await post(token, { url: `${fixture.baseUrl}/xss` });
    expect(res.body.resource.title).not.toMatch(/<script|alert\(1\)/);
  });

  it("follows redirects", async () => {
    const { token } = await registerUser(app);
    const res = await post(token, { url: `${fixture.baseUrl}/redirect` });
    expect(res.body.extraction.status).toBe("ok");
    expect(res.body.resource.title).toBe("Optimizing MongoDB Query Performance");
  });

  it("still saves the link when the page is inaccessible or not HTML", async () => {
    const { token } = await registerUser(app);
    const missing = await post(token, { url: `${fixture.baseUrl}/missing` });
    expect(missing.status).toBe(201);
    expect(missing.body.extraction.status).toBe("failed");
    expect(missing.body.resource.title).toBe("127.0.0.1");
    const json = await post(token, { url: `${fixture.baseUrl}/json` });
    expect(json.status).toBe(201);
    expect(json.body.extraction.status).toBe("failed");
  });

  it("uses supplied title/description over extracted values", async () => {
    const { token } = await registerUser(app);
    const res = await post(token, { url: `${fixture.baseUrl}/plain`, title: "My title", description: "My description" });
    expect(res.body.resource.title).toBe("My title");
    expect(res.body.resource.description).toBe("My description");
  });

  it("does not fetch private addresses when SSRF protection is on", async () => {
    config.allowPrivateUrls = false;
    const { token } = await registerUser(app);
    for (const url of [`${fixture.baseUrl}/article`, "http://169.254.169.254/latest/meta-data", "http://localhost:9999/x", "http://[::1]/x"]) {
      const res = await post(token, { url });
      expect(res.status, url).toBe(201);
      expect(res.body.extraction.status, url).toBe("blocked");
    }
  });

  it("detects GitHub and YouTube content types without fetching", async () => {
    const { token } = await registerUser(app);
    const gh = await post(token, { url: "https://github.com/vercel/next.js", extract: false });
    const yt = await post(token, { url: "https://www.youtube.com/watch?v=abc123", extract: false });
    expect(gh.body.resource.contentType).toBe("repository");
    expect(gh.body.resource.domain).toBe("github.com");
    expect(yt.body.resource.contentType).toBe("video");
    expect(yt.body.extraction.status).toBe("skipped");
  });

  it("prevents duplicates per user, ignoring tracking params and fragments", async () => {
    const { token } = await registerUser(app);
    const first = await post(token, { url: "https://example.com/post?utm_source=x#top", extract: false });
    expect(first.status).toBe(201);
    const dup = await post(token, { url: "https://www.example.com/post/", extract: false });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe("DUPLICATE_RESOURCE");
    expect(dup.body.error.details.id).toBe(first.body.resource.id);
  });

  it("saves notes and selections (multiple selections per page are allowed)", async () => {
    const { token } = await registerUser(app);
    const note = await post(token, { title: "Ideas", noteBody: "Build a memory app" });
    expect(note.body.resource.contentType).toBe("note");
    expect(note.body.resource.extractedText).toBe("Build a memory app");
    const untitled = await post(token, { noteBody: "First line becomes the title\nsecond line" });
    expect(untitled.body.resource.title).toBe("First line becomes the title");

    const body = { url: "https://example.com/long", title: "Long read", selectedText: "An interesting sentence." };
    const s1 = await post(token, body);
    const s2 = await post(token, { ...body, selectedText: "Another sentence." });
    expect(s1.status).toBe(201);
    expect(s2.status).toBe(201);
    expect(s1.body.resource.contentType).toBe("selection");
    expect(s1.body.resource.selectedText).toBe("An interesting sentence.");
  });

  it("validates input", async () => {
    const { token } = await registerUser(app);
    expect((await post(token, {})).status).toBe(400);
    expect((await post(token, { url: "javascript:alert(1)" })).status).toBe(400);
    expect((await post(token, { url: "ftp://example.com/file" })).status).toBe(400);
    expect((await post(token, { url: "https://example.com", tags: ["bad tag/with slash"] })).status).toBe(400);
    expect((await post(token, { title: "x", selectedText: "no url" })).status).toBe(400);
  });
});

describe("listing, reading, updating, deleting", () => {
  async function seed(token: string) {
    await post(token, { url: "https://a.example.com/one", title: "Alpha", extract: false, tags: ["x"] });
    await post(token, { url: "https://github.com/o/repo", title: "Bravo repo", extract: false, tags: ["x", "y"] });
    await post(token, { title: "Charlie note", noteBody: "body" });
    await post(token, { url: "https://www.youtube.com/watch?v=1", title: "Delta video", extract: false });
  }

  it("paginates and never returns heavy fields in lists", async () => {
    const { token } = await registerUser(app);
    await seed(token);
    const page1 = await request(app).get("/api/resources?limit=3").set(bearer(token));
    expect(page1.body).toMatchObject({ total: 4, page: 1, limit: 3, pages: 2 });
    expect(page1.body.items).toHaveLength(3);
    expect(page1.body.items[0].title).toBe("Delta video"); // newest first
    const page2 = await request(app).get("/api/resources?limit=3&page=2").set(bearer(token));
    expect(page2.body.items).toHaveLength(1);
    for (const item of [...page1.body.items, ...page2.body.items]) {
      expect(item).not.toHaveProperty("extractedText");
      expect(item).not.toHaveProperty("selectedText");
      expect(item).not.toHaveProperty("embedding");
    }
  });

  it("filters by type, tag and title/domain text, and sorts", async () => {
    const { token } = await registerUser(app);
    await seed(token);
    const get = async (qs: string) => (await request(app).get(`/api/resources?${qs}`).set(bearer(token))).body;
    expect((await get("type=repository")).items.map((i: any) => i.title)).toEqual(["Bravo repo"]);
    expect((await get("type=note,video")).total).toBe(2);
    expect((await get("tag=x")).total).toBe(2);
    expect((await get("q=github")).items[0].title).toBe("Bravo repo");
    expect((await get("q=alph")).items[0].title).toBe("Alpha");
    expect((await get("sort=title")).items.map((i: any) => i.title)).toEqual(["Alpha", "Bravo repo", "Charlie note", "Delta video"]);
    expect((await get("sort=oldest")).items[0].title).toBe("Alpha");
    expect((await request(app).get("/api/resources?type=bogus").set(bearer(token))).status).toBe(400);
  });

  it("returns full details, updates metadata/tags, and deletes", async () => {
    const { token } = await registerUser(app);
    const created = await post(token, { url: `${fixture.baseUrl}/article`, tags: ["a"] });
    const id = created.body.resource.id;

    const detail = await request(app).get(`/api/resources/${id}`).set(bearer(token));
    expect(detail.status).toBe(200);
    expect(detail.body.resource.extractedText).toContain("compound indexes");

    const patched = await request(app)
      .patch(`/api/resources/${id}`)
      .set(bearer(token))
      .send({ title: "Renamed", description: "New description", tags: ["Db", "perf", "db"] });
    expect(patched.status).toBe(200);
    expect(patched.body.resource).toMatchObject({ title: "Renamed", description: "New description", tags: ["db", "perf"] });

    expect((await request(app).patch(`/api/resources/${id}`).set(bearer(token)).send({})).status).toBe(400);
    expect((await request(app).patch(`/api/resources/${id}`).set(bearer(token)).send({ noteBody: "x" })).status).toBe(400);

    expect((await request(app).delete(`/api/resources/${id}`).set(bearer(token))).status).toBe(204);
    expect((await request(app).get(`/api/resources/${id}`).set(bearer(token))).status).toBe(404);
    expect((await request(app).delete(`/api/resources/${id}`).set(bearer(token))).status).toBe(404);
  });

  it("allows editing the body of notes only", async () => {
    const { token } = await registerUser(app);
    const note = await post(token, { title: "N", noteBody: "old" });
    const res = await request(app).patch(`/api/resources/${note.body.resource.id}`).set(bearer(token)).send({ noteBody: "new body" });
    expect(res.body.resource.extractedText).toBe("new body");
  });

  it("returns 404 for malformed ids", async () => {
    const { token } = await registerUser(app);
    expect((await request(app).get("/api/resources/not-an-id").set(bearer(token))).status).toBe(404);
  });

  it("reports stats per content type", async () => {
    const { token } = await registerUser(app);
    await seed(token);
    const res = await request(app).get("/api/resources/stats").set(bearer(token));
    expect(res.body).toEqual({ total: 4, byType: { website: 1, repository: 1, note: 1, video: 1 } });
  });
});

describe("user isolation", () => {
  it("never exposes or lets users modify another user's resources", async () => {
    const alice = await registerUser(app);
    const bob = await registerUser(app);
    const created = await post(alice.token, { url: "https://example.com/private", title: "Alice secret", extract: false, tags: ["secret"] });
    const id = created.body.resource.id;

    expect((await request(app).get(`/api/resources/${id}`).set(bearer(bob.token))).status).toBe(404);
    expect((await request(app).patch(`/api/resources/${id}`).set(bearer(bob.token)).send({ title: "hacked" })).status).toBe(404);
    expect((await request(app).delete(`/api/resources/${id}`).set(bearer(bob.token))).status).toBe(404);

    const list = await request(app).get("/api/resources").set(bearer(bob.token));
    expect(list.body.total).toBe(0);
    expect((await request(app).get("/api/tags").set(bearer(bob.token))).body.tags).toEqual([]);
    expect((await request(app).get("/api/search?q=secret").set(bearer(bob.token))).body.results).toEqual([]);

    // Alice's data is untouched, and Bob can save the same URL without a duplicate conflict.
    const still = await Resource.findById(id);
    expect(still?.title).toBe("Alice secret");
    const bobSame = await post(bob.token, { url: "https://example.com/private", extract: false });
    expect(bobSame.status).toBe(201);
  });
});

describe("tags", () => {
  it("lists, renames, merges and deletes tags", async () => {
    const { token } = await registerUser(app);
    await post(token, { url: "https://example.com/1", title: "1", extract: false, tags: ["js", "web"] });
    await post(token, { url: "https://example.com/2", title: "2", extract: false, tags: ["js"] });

    let tags = (await request(app).get("/api/tags").set(bearer(token))).body.tags;
    expect(tags).toEqual([{ tag: "js", count: 2 }, { tag: "web", count: 1 }]);

    const renamed = await request(app).patch("/api/tags/web").set(bearer(token)).send({ name: "Frontend" });
    expect(renamed.status).toBe(200);
    tags = (await request(app).get("/api/tags").set(bearer(token))).body.tags;
    expect(tags.map((t: any) => t.tag).sort()).toEqual(["frontend", "js"]);

    await request(app).patch("/api/tags/frontend").set(bearer(token)).send({ name: "js" }); // merge
    tags = (await request(app).get("/api/tags").set(bearer(token))).body.tags;
    expect(tags).toEqual([{ tag: "js", count: 2 }]);

    expect((await request(app).delete("/api/tags/js").set(bearer(token))).status).toBe(200);
    expect((await request(app).get("/api/tags").set(bearer(token))).body.tags).toEqual([]);
    expect((await request(app).delete("/api/tags/missing").set(bearer(token))).status).toBe(404);
  });
});
