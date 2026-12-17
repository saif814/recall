import http from "node:http";

const page = `<!doctype html><html><head>
<title>Optimizing MongoDB Query Performance</title>
<meta name="description" content="A practical guide to making database queries faster">
<meta property="og:type" content="article">
</head><body><main><h1>Optimizing MongoDB Query Performance</h1>
<p>Create compound indexes, run explain on slow queries and avoid collection scans so your MongoDB queries run faster.</p></main></body></html>`;

http
  .createServer((req, res) => {
    if (req.url === "/health") {
      res.writeHead(200, { "content-type": "text/plain" });
      res.end("ok");
    } else if (req.url?.startsWith("/mongo-optimization")) {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(page);
    } else {
      res.writeHead(404);
      res.end("not found");
    }
  })
  .listen(4020, "127.0.0.1", () => console.log("[e2e] fixture site on http://127.0.0.1:4020"));
