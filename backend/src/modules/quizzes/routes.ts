import { Router } from "express";
import type { Repository } from "../../repo/types.js";
import { body } from "../../middleware/validate.js";
import { requireAuth } from "../../middleware/session.js";
import { createQuizzesService } from "./service.js";
import { submitQuizSchema, type SubmitQuizInput } from "./schemas.js";

export interface QuizzesRouterDeps {
  repo: Repository;
}

/**
 * Mounted at `/api`, so the paths read as the spec's own: /api/quizzes/:id[/submit|/results].
 * Reading a quiz is public, like the rest of the catalogue, but options are served without the answer key.
 * Submitting writes an attempt, so it requires a session — the score is always computed from the stored key.
 */
export function createQuizzesRouter({ repo }: QuizzesRouterDeps): Router {
  const router = Router();
  const service = createQuizzesService({ repo });

  router.get("/quizzes/:id", async (req, res, next) => {
    try {
      res.json({ data: { quiz: await service.getQuiz(req.params.id, req.currentUser) } });
    } catch (error) {
      next(error);
    }
  });

  router.post("/quizzes/:id/submit", requireAuth, body(submitQuizSchema), async (req, res, next) => {
    try {
      const input = req.body as SubmitQuizInput;
      const result = await service.submit(req.params.id, req.currentUser!, input.answers);
      res.status(201).json({ data: result });
    } catch (error) {
      next(error);
    }
  });

  router.get("/quizzes/:id/results", requireAuth, async (req, res, next) => {
    try {
      res.json({ data: await service.results(req.params.id, req.currentUser!) });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
