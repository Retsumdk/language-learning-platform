import { Router } from "express";
import type { AppConfig } from "../../config.js";
import type { Repository } from "../../repo/types.js";
import { body } from "../../middleware/validate.js";
import { rateLimit } from "../../middleware/rateLimit.js";
import { requireAuth } from "../../middleware/session.js";
import { toPublicUser } from "../users/presenter.js";
import { loginSchema, registerSchema } from "./schemas.js";
import { createAuthService } from "./service.js";
import type { SessionStore } from "./sessionStore.js";

export interface AuthRouterDeps {
  config: AppConfig;
  repo: Repository;
  sessions: SessionStore;
}

const COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export function createAuthRouter({ config, repo, sessions }: AuthRouterDeps): Router {
  const router = Router();
  const service = createAuthService({ repo, sessions });

  const cookieOptions = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: config.isProduction,
    path: "/",
    maxAge: COOKIE_MAX_AGE_MS
  };

  // A stolen password should be expensive to guess; a real learner never hits this budget.
  // 20 per address per 15 minutes still makes guessing hopeless, and leaves room for a shared office
  // connection — or the browser suite, which signs in once per scenario from one address.
  const loginLimit = rateLimit({ windowMs: 15 * 60 * 1000, max: 20 });
  const registerLimit = rateLimit({ windowMs: 60 * 60 * 1000, max: 5 });

  router.post("/register", registerLimit, body(registerSchema), async (req, res, next) => {
    try {
      const { user, sessionId } = await service.register(req.body);
      res.cookie(config.sessionCookieName, sessionId, cookieOptions);
      res.status(201).json({ data: { user } });
    } catch (error) {
      next(error);
    }
  });

  router.post("/login", loginLimit, body(loginSchema), async (req, res, next) => {
    try {
      const { user, sessionId } = await service.login(req.body);
      res.cookie(config.sessionCookieName, sessionId, cookieOptions);
      res.json({ data: { user } });
    } catch (error) {
      next(error);
    }
  });

  router.post("/logout", (req, res) => {
    service.logout(req.sessionId);
    res.clearCookie(config.sessionCookieName, { path: "/", httpOnly: true, sameSite: "lax", secure: config.isProduction });
    res.json({ data: { signedOut: true } });
  });

  router.get("/me", requireAuth, (req, res) => {
    res.json({ data: { user: toPublicUser(req.currentUser!) } });
  });

  return router;
}
