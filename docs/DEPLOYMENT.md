# Deployment

Target: MongoDB Atlas (database), Render (API), Vercel (web). The local setup is tested; the Render and Vercel steps have not been run end to end yet, so expect to adjust small things.

## 0. Prepare the repository

```powershell
cd path\to\recall
npm install            # generates package-lock.json
git init; git add .; git commit -m "Recall"
# push to GitHub
```

Commit `package-lock.json`. Never commit `.env` files (they are git-ignored).

## 1. Database

Follow [ATLAS_SETUP.md](ATLAS_SETUP.md). Keep the connection string.

## 2. API on Render

- New → Blueprint → select the repository (uses `render.yaml`), or create a Web Service manually:
  - Build command: `npm install --include=dev && npm run build -w @recall/api`
  - Start command: `node apps/api/dist/server.js`
  - Health check path: `/api/health`
- Environment variables: `MONGODB_URI` (Atlas string), `JWT_SECRET` (Render can generate it; at least 32 chars), `CORS_ORIGINS` (your Vercel URL, comma-separated if several, no trailing slash), `TRUST_PROXY=1`, `NODE_ENV=production`. Leave `ALLOW_PRIVATE_URLS=false` (the API refuses to start in production if it is true).
- Render free web services sleep after inactivity; the first request after a pause is slow.
- Semantic search needs Ollama, which will not run on Render's free tier. Keep `EMBEDDINGS_ENABLED=false` there, or point `OLLAMA_URL` at a machine you control.

## 3. Web on Vercel

- Import the repository. Set **Root Directory** to `apps/web`.
- `apps/web/vercel.json` sets the install command (installs the whole monorepo from the root), build command, output directory and SPA rewrites.
- Environment variable: `VITE_API_URL` = your Render URL (for example `https://recall-api.onrender.com`).
- After the first deploy, add the Vercel URL to `CORS_ORIGINS` on Render and redeploy the API.

## 4. Extension against production

Load the extension, enter the Render URL as the server and sign in (see [EXTENSION.md](EXTENSION.md)). For the Chrome Web Store you would additionally need icons, a privacy policy, and to replace the localhost host permissions.

## Post-deploy smoke test

1. `https://<render-url>/api/health` returns `{"status":"ok"}`.
2. Register on the Vercel site, save a page, find it by a word from its body, delete it.
3. Check Render logs for `Recall API listening`.
