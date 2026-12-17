import { afterEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config";
import { cosine, embeddings, normalizeVector } from "../src/services/embedding.service";
import { parseMetadata } from "../src/services/metadata.service";
import { SsrfError, assertSafeUrl, isPrivateIp } from "../src/utils/ssrf";
import { cleanLine, escapeRegex, stripHtml } from "../src/utils/text";
import { detectContentType, normalizeUrl } from "../src/utils/url";

describe("isPrivateIp", () => {
  it.each([
    "127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "0.0.0.0",
    "100.64.0.1", "224.0.0.1", "255.255.255.255", "::1", "::", "fe80::1", "fc00::1", "fd12:3456::1",
    "::ffff:127.0.0.1", "::ffff:7f00:1", "::ffff:10.0.0.1", "64:ff9b::7f00:1", "2002:7f00:1::1", "not-an-ip",
  ])("blocks %s", (ip) => {
    expect(isPrivateIp(ip)).toBe(true);
  });
  it.each(["8.8.8.8", "1.1.1.1", "172.32.0.1", "11.0.0.1", "93.184.216.34", "2606:4700:4700::1111", "::ffff:8.8.8.8"])("allows %s", (ip) => {
    expect(isPrivateIp(ip)).toBe(false);
  });
});

describe("assertSafeUrl", () => {
  it("blocks non-http schemes, credentials, localhost names and private literals", () => {
    for (const url of [
      "file:///etc/passwd", "ftp://example.com", "gopher://x", "http://user:pw@example.com",
      "http://localhost/", "http://foo.localhost/", "http://printer.local/", "http://metadata.internal/",
      "http://127.0.0.1/", "http://[::1]/", "http://2130706433/", "http://0x7f.0.0.1/", "http://169.254.169.254/",
    ]) {
      expect(() => assertSafeUrl(url, false), url).toThrow(SsrfError);
    }
  });
  it("allows public hosts", () => {
    expect(assertSafeUrl("https://example.com/path", false).hostname).toBe("example.com");
    expect(assertSafeUrl("http://8.8.8.8/", false).hostname).toBe("8.8.8.8");
  });
  it("allows private hosts only when explicitly permitted", () => {
    expect(assertSafeUrl("http://127.0.0.1:3000/", true).port).toBe("3000");
  });
});

describe("url helpers", () => {
  it("normalizes urls and strips credentials", () => {
    const n = normalizeUrl("https://user:pw@www.Example.com/A/b/?b=2&a=1&utm_source=x#frag");
    expect(n.domain).toBe("example.com");
    expect(n.url).not.toContain("pw");
    expect(n.urlKey).toBe("example.com/A/b?a=1&b=2");
  });
  it("rejects non-http urls", () => {
    expect(() => normalizeUrl("javascript:alert(1)")).toThrow();
    expect(() => normalizeUrl("not a url")).toThrow();
  });
  it("detects content types", () => {
    expect(detectContentType(new URL("https://github.com/a/b"))).toBe("repository");
    expect(detectContentType(new URL("https://github.com/a/b/tree/main"))).toBe("repository");
    expect(detectContentType(new URL("https://github.com/topics/node"))).toBe("website");
    expect(detectContentType(new URL("https://github.com/a"))).toBe("website");
    expect(detectContentType(new URL("https://youtu.be/xyz"))).toBe("video");
    expect(detectContentType(new URL("https://example.com"))).toBe("website");
  });
});

describe("text helpers", () => {
  it("strips markup, scripts and control characters", () => {
    expect(stripHtml(`<b>Hi</b> <script>alert(1)</script>there &amp; <img src=x onerror=alert(1)>\u0007`)).toBe("Hi there &");
    expect(cleanLine("<p>a</p>".repeat(500), 10)).toHaveLength(10);
  });
  it("escapes regex metacharacters", () => {
    expect(new RegExp(escapeRegex("a.b(c)*")).test("xa.b(c)*y")).toBe(true);
    expect(new RegExp(escapeRegex("a.b")).test("axb")).toBe(false);
  });
});

describe("parseMetadata", () => {
  const html = `<!doctype html><html><head>
    <title> Fallback  title </title>
    <meta property="og:title" content="OG &amp; Title">
    <meta property="og:description" content="Desc <i>with</i> markup">
    <meta property="og:image" content="/cover.png">
    <meta property="og:type" content="article">
  </head><body>
    <header>Site header</header><nav>menu</nav>
    <article><h1>Heading</h1><p>Main   content here.</p><script>steal()</script><style>.x{}</style></article>
    <aside>ad</aside><footer>legal</footer></body></html>`;

  it("extracts title, description, thumbnail, type and cleaned text", () => {
    const m = parseMetadata(html, "https://example.com/blog/post");
    expect(m.title).toBe("OG & Title");
    expect(m.description).toBe("Desc with markup");
    expect(m.thumbnail).toBe("https://example.com/cover.png");
    expect(m.contentType).toBe("article");
    expect(m.extractedText).toBe("Heading Main content here.");
  });
  it("falls back to <title> and rejects non-http thumbnails", () => {
    const m = parseMetadata(`<title>Only title</title><meta property="og:image" content="javascript:alert(1)"><body>x</body>`, "https://e.com");
    expect(m.title).toBe("Only title");
    expect(m.thumbnail).toBeNull();
    expect(m.contentType).toBeUndefined();
  });
  it("handles empty documents", () => {
    expect(parseMetadata("", "https://e.com")).toMatchObject({ title: "", description: "", extractedText: "" });
  });
});

describe("embeddings provider", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    config.embeddingsEnabled = false;
    embeddings.resetCache();
  });

  it("vector math", () => {
    expect(cosine([1, 0], [1, 0])).toBeCloseTo(1);
    expect(cosine([1, 0], [0, 1])).toBeCloseTo(0);
    expect(cosine([1, 2], [1])).toBe(0);
    const n = normalizeVector([3, 4]);
    expect(n[0]).toBeCloseTo(0.6);
    expect(n[1]).toBeCloseTo(0.8);
  });

  it("reports disabled when the feature flag is off", async () => {
    const a = await embeddings.getAvailability(true);
    expect(a).toMatchObject({ enabled: false, reachable: false });
    expect(await embeddings.isAvailable()).toBe(false);
  });

  it("detects a reachable server with the model installed", async () => {
    config.embeddingsEnabled = true;
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ models: [{ name: `${config.embeddingModel}:latest` }] }))));
    expect(await embeddings.isAvailable()).toBe(true);
  });

  it("reports a missing model and an unreachable server", async () => {
    config.embeddingsEnabled = true;
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ models: [{ name: "llama3:latest" }] }))));
    expect((await embeddings.getAvailability(true)).reason).toMatch(/ollama pull/);
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("ECONNREFUSED"); }));
    const a = await embeddings.getAvailability(true);
    expect(a.reachable).toBe(false);
    expect(a.reason).toMatch(/not reachable/);
  });

  it("embeds text through /api/embed and returns a unit vector", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ embeddings: [[3, 4]] })));
    vi.stubGlobal("fetch", fetchMock);
    const v = await embeddings.embed("hello", "query");
    expect(v[0]).toBeCloseTo(0.6);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/api\/embed$/);
    expect(JSON.parse(String(init.body)).model).toBe(config.embeddingModel);
  });

  it("falls back to the legacy endpoint and validates responses", async () => {
    const legacy = vi.fn(async (url: string) =>
      String(url).endsWith("/api/embed") ? new Response("nope", { status: 404 }) : new Response(JSON.stringify({ embedding: [0, 2] })),
    );
    vi.stubGlobal("fetch", legacy);
    expect(await embeddings.embed("x", "document")).toEqual([0, 1]);

    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ embeddings: [["a"]] }))));
    await expect(embeddings.embed("x", "document")).rejects.toThrow(/invalid embedding/);
    vi.stubGlobal("fetch", vi.fn(async () => new Response("err", { status: 500 })));
    await expect(embeddings.embed("x", "document")).rejects.toThrow(/HTTP 500/);
  });
});
