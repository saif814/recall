import { Router } from "express";
import { asyncHandler } from "../middleware/error";
import { requireAuth } from "../middleware/auth";
import * as auth from "../controllers/auth.controller";
import * as resources from "../controllers/resource.controller";
import * as searchCtl from "../controllers/search.controller";
import * as tags from "../controllers/tag.controller";

export interface RouteLimiters {
  auth: any;
  capture: any;
}

export function buildRouter(limiters: RouteLimiters): Router {
  const router = Router();

  router.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  // --- auth ---
  router.post("/auth/register", limiters.auth, asyncHandler(auth.register));
  router.post("/auth/login", limiters.auth, asyncHandler(auth.login));
  router.get("/auth/me", requireAuth, asyncHandler(auth.me));
  router.post("/auth/logout", requireAuth, auth.logout);

  // --- resources (all routes below require authentication and are scoped to the caller) ---
  router.get("/resources", requireAuth, asyncHandler(resources.list));
  router.post("/resources", requireAuth, limiters.capture, asyncHandler(resources.create));
  router.get("/resources/stats", requireAuth, asyncHandler(resources.stats));
  router.get("/resources/:id", requireAuth, asyncHandler(resources.get));
  router.patch("/resources/:id", requireAuth, asyncHandler(resources.update));
  router.delete("/resources/:id", requireAuth, asyncHandler(resources.remove));

  // --- tags ---
  router.get("/tags", requireAuth, asyncHandler(tags.list));
  router.patch("/tags/:tag", requireAuth, asyncHandler(tags.rename));
  router.delete("/tags/:tag", requireAuth, asyncHandler(tags.remove));

  // --- search ---
  router.get("/search", requireAuth, asyncHandler(searchCtl.query));
  router.get("/search/status", requireAuth, asyncHandler(searchCtl.status));
  router.post("/search/reindex", requireAuth, asyncHandler(searchCtl.reindex));

  return router;
}
