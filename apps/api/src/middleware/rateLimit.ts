import rateLimit from "express-rate-limit";

const handler = (message: string) => ({ error: { code: "RATE_LIMITED", message } });

export function createLimiters(opts: { enabled: boolean; authLimit?: number }) {
  const noop = (_req: unknown, _res: unknown, next: () => void) => next();
  if (!opts.enabled) return { api: noop, auth: noop, capture: noop };
  return {
    // Generic safety net for every API call.
    api: rateLimit({ windowMs: 60_000, limit: 300, standardHeaders: "draft-7", legacyHeaders: false, message: handler("Too many requests, slow down") }),
    // Credential stuffing / brute force protection.
    auth: rateLimit({
      windowMs: 15 * 60_000,
      limit: opts.authLimit ?? 20,
      standardHeaders: "draft-7",
      legacyHeaders: false,
      message: handler("Too many authentication attempts, try again later"),
    }),
    // Creating a resource can trigger an outbound page fetch, so it is limited more tightly.
    capture: rateLimit({ windowMs: 60_000, limit: 40, standardHeaders: "draft-7", legacyHeaders: false, message: handler("Too many captures, slow down") }),
  };
}
