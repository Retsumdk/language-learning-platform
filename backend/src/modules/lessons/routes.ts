import { Router } from "express";
import type { Repository } from "../../repo/types.js";
import { createLessonsService } from "./service.js";

export interface LessonsRouterDeps {
  repo: Repository;
}

/**
 * Mounted at `/api`, so the path reads as the spec's own: /api/lessons/:id.
 * Reading a lesson is public — the catalogue is browsable before signing in — but a student only ever
 * receives a published lesson in a published course; anything else is 404 rather than 403, so the
 * endpoint does not confirm that a draft exists.
 */
export function createLessonsRouter({ repo }: LessonsRouterDeps): Router {
  const router = Router();
  const service = createLessonsService({ repo });

  router.get("/lessons/:id", async (req, res, next) => {
    try {
      res.json({ data: { lesson: await service.getLesson(req.params.id, req.currentUser) } });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
