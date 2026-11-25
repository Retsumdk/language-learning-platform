import { Router } from "express";
import type { Repository } from "../../repo/types.js";
import { body } from "../../middleware/validate.js";
import { requireAuth } from "../../middleware/session.js";
import { createAuthService } from "../auth/service.js";
import { passwordSchema, profileSchema } from "../auth/schemas.js";
import type { SessionStore } from "../auth/sessionStore.js";
import { toPublicUser } from "./presenter.js";

export interface UsersRouterDeps {
  repo: Repository;
  sessions: SessionStore;
}

export function createUsersRouter({ repo, sessions }: UsersRouterDeps): Router {
  const router = Router();
  const service = createAuthService({ repo, sessions });

  router.get("/profile", requireAuth, (req, res) => {
    res.json({ data: { user: toPublicUser(req.currentUser!) } });
  });

  router.put("/profile", requireAuth, body(profileSchema), async (req, res, next) => {
    try {
      const user = await service.updateProfile(req.currentUser!.id, req.body);
      res.json({ data: { user } });
    } catch (error) {
      next(error);
    }
  });

  router.put("/password", requireAuth, body(passwordSchema), async (req, res, next) => {
    try {
      await service.changePassword(req.currentUser!.id, req.sessionId, req.body);
      res.json({ data: { changed: true } });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
