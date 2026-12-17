import { randomUUID } from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";
import type { Express } from "express";
import request from "supertest";

export async function registerUser(app: Express, email = `user-${randomUUID()}@example.com`, password = "correct-horse-battery") {
  const res = await request(app).post("/api/auth/register").send({ email, password });
  if (res.status !== 201) throw new Error(`register failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { token: res.body.token as string, user: res.body.user as { id: string; email: string }, email, password };
}

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

export interface FixturePage {
  status?: number;
  type?: string;
  body: string;
  headers?: Record<string, string>;
}

/** Tiny local HTTP server used as a stand-in for "the internet" in metadata extraction tests. */
export async function startFixtureServer(pages: Record<string, FixturePage>) {
  const server = http.createServer((req, res) => {
    const page = pages[(req.url ?? "").split("?")[0] ?? ""];
    if (!page) {
      res.writeHead(404, { "content-type": "text/plain" });
      res.end("not found");
      return;
    }
    res.writeHead(page.status ?? 200, { "content-type": page.type ?? "text/html; charset=utf-8", ...page.headers });
    res.end(page.body);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

export function htmlPage(opts: { title: string; description?: string; ogType?: string; image?: string; body: string }): FixturePage {
  const meta = [
    opts.description ? `<meta name="description" content="${opts.description}">` : "",
    opts.ogType ? `<meta property="og:type" content="${opts.ogType}">` : "",
    opts.image ? `<meta property="og:image" content="${opts.image}">` : "",
  ].join("\n");
  return {
    body: `<!doctype html><html><head><title>${opts.title}</title>${meta}<script>window.evil = 1</script></head>
<body><nav>Home About Contact</nav><main><h1>${opts.title}</h1><p>${opts.body}</p></main><footer>Copyright footer text</footer></body></html>`,
  };
}
