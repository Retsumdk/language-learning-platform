import type { RequestHandler } from "express";
import type { AppConfig } from "../config.js";
import type { Repository, Role } from "../repo/types.js";
import type { SessionStore } from "../modules/auth/sessionStore.js";
import { AppError } from "../utils/errors.js";

export interface SessionMiddlewareOptions {
  config: AppConfig;
  repo: Repository;
  store: SessionStore;
}

/** Reads the session cookie and loads the user. Never rejects: a bad cookie is simply an anonymous request. */
export function attachSession({ config, repo, store }: SessionMiddlewareOptions): RequestHandler {
  return (req, _res, next) => {
    const sid = req.cookies?.[config.sessionCookieName];
    if (typeof sid !== "string" || sid.length === 0) {
      next();
      return;
    }
    const session = store.get(sid);
    if (!session) {
      next();
      return;
    }
    repo.users
      .findById(session.userId)
      .then((user) => {
        if (!user || user.disabled) {
          store.destroy(sid);
          next();
          return;
        }
        req.currentUser = user;
        req.sessionId = sid;
        next();
      })
      .catch(next);
  };
}

export const requireAuth: RequestHandler = (req, _res, next) => {
  if (!req.currentUser) {
    next(AppError.unauthorized());
    return;
  }
  next();
};

export function requireRole(role: Role): RequestHandler {
  return (req, _res, next) => {
    if (!req.currentUser) {
      next(AppError.unauthorized());
      return;
    }
    if (req.currentUser.role !== role) {
      next(AppError.forbidden());
      return;
    }
    next();
  };
}
