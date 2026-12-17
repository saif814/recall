# Recall

Recall is a personal internet memory. Save pages, videos, repositories, highlights and notes, then find them again by describing what you remember, even when you no longer know the title, URL, or exact words.


## What is in the box

| Part | Location | Stack |
|---|---|---|
| Web app | `apps/web` | React, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query |
| API | `apps/api` | Node, Express, TypeScript, Zod, Mongoose, JWT + bcrypt |
| Chrome extension | `apps/extension` | Manifest V3, plain JavaScript (no build step) |
| Shared types and validation | `packages/shared` | TypeScript, Zod |
| Docs | `docs/` | Architecture, Atlas, deployment, semantic search, extension, verification |

## Features

- Accounts with bcrypt-hashed passwords, JWT auth, protected endpoints, auth rate limiting, per-user data isolation.
- Capture: web pages (title, description, thumbnail, domain and readable text extracted automatically), GitHub repositories, YouTube videos, selected text, and manual notes. Duplicate URLs are rejected per user.
- Management: list with pagination, filter by type or tag, sort, filter by title/domain, edit title/description/tags (and note bodies), delete with confirmation, tag rename/merge/delete.
- Search: exact title, keyword (MongoDB text index with stemming), partial/prefix, domain and tag matching, merged into one ranked list with a match type, score, excerpt and highlighting. Optional semantic retrieval from local Ollama embeddings; when it is unavailable search continues with keywords and says so.
- Security: SSRF-safe page fetching (private ranges blocked at DNS-resolution time, redirects re-validated, size and time limits), HTML never stored or rendered (extracted content is plain text), request size limits, CORS allow-list, Helmet headers.

## Quick start (Windows PowerShell)

Prerequisites: Node.js 20 or newer, and a MongoDB database (a free Atlas cluster, see [docs/ATLAS_SETUP.md](docs/ATLAS_SETUP.md), or a local `mongod`).

```powershell
git clone https://github.com/saif814/recall.git
cd recall
npm install

Copy-Item apps\api\.env.example apps\api\.env
Copy-Item apps\web\.env.example apps\web\.env

# Generate a JWT secret and paste it into apps\api\.env as JWT_SECRET=...
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"

# Edit apps\api\.env: set MONGODB_URI (Atlas string or mongodb://127.0.0.1:27017/recall) and JWT_SECRET
notepad apps\api\.env

npm run dev
```

The web app is at http://localhost:5173 and the API at http://localhost:4000 (`/api/health`).

If PowerShell blocks `npm` with an execution-policy error, run `npm.cmd` instead of `npm`, or `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

## Testing

```powershell
npm test                 # shared + API (Vitest/Supertest) + extension unit tests
npm run typecheck        # TypeScript across shared, API and web
npx playwright install chromium
npm run test:e2e         # Playwright, starts API + web + fixture site itself
```

- API tests use `mongodb-memory-server`, which downloads a MongoDB binary the first time (needs internet once). To use your own MongoDB instead: `$env:TEST_MONGODB_URI="mongodb://127.0.0.1:27017"; npm test`.
- E2E tests start their own API on port 4010 (in-memory MongoDB), the web app on 5180, and a fixture page on 4020. They cover: register, login, save a page, find it with a body-text query, open, edit tags, delete, plus a second user being unable to open the first user's resource.

## Chrome extension

See [docs/EXTENSION.md](docs/EXTENSION.md). Short version: `chrome://extensions` → Developer mode → Load unpacked → choose `apps\extension` → click the Recall icon → sign in with your Recall account.

## Semantic search (optional)

Disabled by default. Keyword search needs nothing extra. To add search by meaning with a local model, see [docs/SEMANTIC_SEARCH.md](docs/SEMANTIC_SEARCH.md). In short: install Ollama, `ollama pull nomic-embed-text`, set `EMBEDDINGS_ENABLED=true`, restart the API, and press "Index existing memories" in Settings.

## Deployment

Recall is not hosted anywhere; run it locally (see Quick start). To host your own copy: frontend on Vercel, API on Render, database on MongoDB Atlas. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). Configs: `render.yaml`, `apps/web/vercel.json`.

## API overview

All routes are under `/api`; everything except `health`, `auth/register` and `auth/login` requires `Authorization: Bearer <token>`.

| Method | Path | Purpose |
|---|---|---|
| POST | `/auth/register`, `/auth/login` | Create account / sign in (returns `{token, user}`) |
| GET | `/auth/me` | Current user |
| POST | `/auth/logout` | Acknowledge logout (tokens are stateless; the client discards its token) |
| GET | `/resources` | Paginated list. Query: `page, limit, type (csv), tag, q, sort` |
| POST | `/resources` | Save URL / selection / note. Returns `{resource, extraction}` |
| GET / PATCH / DELETE | `/resources/:id` | Read (with full text) / edit / delete |
| GET | `/resources/stats` | Counts per content type |
| GET | `/tags` | Tags with counts |
| PATCH / DELETE | `/tags/:tag` | Rename (merges if target exists) / remove from all resources |
| GET | `/search` | Ranked search. Query: `q, page, limit, type, tag, mode (auto|keyword|semantic)` |
| GET | `/search/status` | Semantic search availability and indexing counts |
| POST | `/search/reindex` | Queue embeddings for resources lacking them |

Errors always look like `{ "error": { "code", "message", "details?" } }`.

## Known limitations

See [docs/VERIFICATION.md](docs/VERIFICATION.md). Highlights: pages that need JavaScript to render are not captured (HTML is parsed, not run in a browser); Atlas Search (Lucene) is not used, only MongoDB text indexes plus optional vector search; the web UI is dark-only; the extension has no icons.
