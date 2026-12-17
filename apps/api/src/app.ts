import cors from "cors";
import express, { type Express } from "express";
import helmet from "helmet";
import { config } from "./config";
import { errorHandler, notFoundHandler } from "./middleware/error";
import { createLimiters } from "./middleware/rateLimit";
import { buildRouter } from "./routes";

export interface AppOptions {
  rateLimitEnabled?: boolean;
  authLimit?: number;
}

export function createApp(options: AppOptions = {}): Express {
  const app = express();
  app.disable("x-powered-by");
  if (config.trustProxy > 0) app.set("trust proxy", config.trustProxy);

  app.use(helmet());
  app.use(
    cors({
      // Requests without an Origin header (curl, server-to-server, extension background fetches) are allowed;
      // browsers on other origins only get CORS headers if the origin is whitelisted.
      origin: (origin, callback) => {
        if (!origin || config.corsOrigins.includes(origin)) return callback(null, true);
        return callback(null, false);
      },
      methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
      maxAge: 600,
    }),
  );
  app.use(express.json({ limit: "256kb" }));

  const limiters = createLimiters({ enabled: options.rateLimitEnabled ?? config.rateLimitEnabled, authLimit: options.authLimit });
  app.use("/api", limiters.api);
  app.use("/api", buildRouter(limiters));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
