import { Router } from "express";
import type { Repository } from "../../repo/types.js";
import { body } from "../../middleware/validate.js";
import { requireAuth } from "../../middleware/session.js";
import { createProgressService } from "./service.js";
import { lessonRefSchema, type LessonRefInput } from "./schemas.js";

export interface ProgressRouterDeps {
  repo: Repository;
}

/**
 * Mounted at `/api`, so the paths read as the spec's own: /api/progress and /api/progress/complete.
 * Progress is personal data, so every route here needs a session and always reads the session's
 * own learner — a body can name a lesson, never a user.
 */
export function createProgressRouter({ repo }: ProgressRouterDeps): Router {
  const router = Router();
  const service = createProgressService({ repo });

  router.get("/progress", requireAuth, async (req, res, next) => {
    try {
      res.json({ data: await service.overview(req.currentUser!) });
    } catch (error) {
      next(error);
    }
  });

  router.get("/progress/review", requireAuth, async (req, res, next) => {
    try {
      res.json({ data: await service.reviewDeck(req.currentUser!) });
    } catch (error) {
      next(error);
    }
  });

  router.post("/progress/complete", requireAuth, body(lessonRefSchema), async (req, res, next) => {
    try {
      const input = req.body as LessonRefInput;
      const result = await service.completeLesson(input.lessonId, req.currentUser!);
      // 201 the first time, 200 when it was already complete — either way the record is idempotent.
      res.status(result.progress.updated ? 201 : 200).json({ data: result });
    } catch (error) {
      next(error);
    }
  });

  router.post("/progress/start", requireAuth, body(lessonRefSchema), async (req, res, next) => {
    try {
      const input = req.body as LessonRefInput;
      res.json({ data: await service.startLesson(input.lessonId, req.currentUser!) });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
