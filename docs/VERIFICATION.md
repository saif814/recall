# Verification status and known limitations

## What was run

| Item | Status |
|---|---|
| `npm install` | Passed |
| TypeScript typecheck (`npm run typecheck`) | Passed |
| Shared package tests (Vitest) | 12 passed |
| API tests (Vitest, Supertest, mongodb-memory-server) | 108 passed |
| Extension unit tests | 14 passed |
| Playwright end-to-end tests | 4 passed |
| Web app in a browser (`npm run dev`) | Tested manually, works |
| Real MongoDB Atlas | Connected and tested |
| Real Ollama embeddings | Not tested (tests use a stubbed provider) |
| Chrome extension in Chrome | Not tested manually |
| Render / Vercel deployments | Not tested |

To re-run everything:

    npm install
    npm run typecheck
    npm test
    npx playwright install chromium
    npm run test:e2e

## Known limitations

- Pages that render their content with JavaScript are captured from their static HTML only (no headless browser). Some sites (paywalls, SPAs, bot protection, EU consent redirects) will save with just a URL and title.
- Search quality is bounded by MongoDB text search (English stemming, weights listed in ARCHITECTURE.md). Atlas Search (Lucene: fuzzy matching, synonyms) is not implemented; only MongoDB text indexes, regex partial matching and optional vector similarity are.
- Typos are not corrected (no fuzzy matching) unless the semantic layer is on.
- Partial matching uses unanchored regexes scoped to the user's documents. Fine for personal libraries, not for hundreds of thousands of documents per user.
- The default semantic path scans at most 5,000 recent embeddings per query. The Atlas `$vectorSearch` path is written but unverified.
- The embedding queue is in-process and non-durable (use "Index existing memories" to recover).
- Logout is client-side (stateless JWT): a stolen token stays valid until it expires. No refresh tokens, email verification, or password reset.
- The web token is in `localStorage` (see ARCHITECTURE.md for the trade-off).
- UI is dark only. No light theme, and accessibility was designed in (labels, focus rings, dialog focus trap, reduced motion) but not audited.
- The extension has no icons and `popup.js`/`background.js` are not under automated test.
- No account deletion or data export endpoints.
