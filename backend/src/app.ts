import { existsSync } from "node:fs";
import path from "node:path";
import express, { type Express } from "express";
import cookieParser from "cookie-parser";
import type { AppConfig } from "./config.js";
import type { Repository } from "./repo/types.js";
import { errorHandler, notFound } from "./middleware/errors.js";
import { attachSession } from "./middleware/session.js";
import { MemorySessionStore, type SessionStore } from "./modules/auth/sessionStore.js";
import { createAuthRouter } from "./modules/auth/routes.js";
import { createUsersRouter } from "./modules/users/routes.js";
import { createCatalogRouter } from "./modules/catalog/routes.js";
import { createLessonsRouter } from "./modules/lessons/routes.js";
import { createQuizzesRouter } from "./modules/quizzes/routes.js";
import { createProgressRouter } from "./modules/progress/routes.js";
import { createAdminRouter } from "./modules/admin/routes.js";

export interface AppOptions {
  config: AppConfig;
  repo: Repository;
  /** Injectable so tests can drive the clock and assert session expiry. */
  sessions?: SessionStore;
  /**
   * Built single-page app (frontend/dist). When it exists the API also serves the UI, so one
   * process answers both and every route works on a cold URL. Tests omit it and get the API only.
   */
  staticDir?: string;
}

const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin"
};

export function createApp({ config, repo, sessions = new MemorySessionStore(), staticDir }: AppOptions): Express {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use((_req, res, next) => {
    for (const [key, value] of Object.entries(SECURITY_HEADERS)) res.setHeader(key, value);
    next();
  });
  app.use(express.json({ limit: config.bodyLimit }));
  app.use(cookieParser());
  app.use(attachSession({ config, repo, store: sessions }));

  app.get("/api/health", async (_req, res, next) => {
    try {
      const health = await repo.health();
      res.json({
        data: {
          status: "ok",
          storage: health.storage,
          demoMode: config.demoMode,
          counts: health.counts,
          time: new Date().toISOString()
        }
      });
    } catch (error) {
      next(error);
    }
  });

  app.use("/api/auth", createAuthRouter({ config, repo, sessions }));
  app.use("/api/users", createUsersRouter({ repo, sessions }));
  app.use("/api", createCatalogRouter({ repo }));
  app.use("/api", createLessonsRouter({ repo }));
  app.use("/api", createQuizzesRouter({ repo }));
  app.use("/api", createProgressRouter({ repo }));
  app.use("/api/admin", createAdminRouter({ repo }));

  const indexPath = staticDir ? path.join(staticDir, "index.html") : null;
  const servesSpa = indexPath !== null && existsSync(indexPath);

  if (servesSpa && indexPath) {
    // Hashed assets are safe to cache; the shell itself is sent by the deep-link fallback below.
    app.use(express.static(staticDir!, { index: false, maxAge: "1h" }));
    app.get("*", (req, res, next) => {
      if (req.path.startsWith("/api/")) {
        next();
        return;
      }
      res.sendFile(indexPath);
    });
  } else {
    app.get("/", (_req, res) => {
      res.json({
        data: {
          name: "SaySo language learning API",
          docs: "/api/health",
          version: "0.1.0"
        }
      });
    });
  }

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
