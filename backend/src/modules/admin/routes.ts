import { Router } from "express";
import type { Repository } from "../../repo/types.js";
import { requireAuth, requireRole } from "../../middleware/session.js";
import { body } from "../../middleware/validate.js";
import { createAdminService } from "./service.js";
import {
  courseCreateSchema,
  courseUpdateSchema,
  grammarCreateSchema,
  grammarUpdateSchema,
  lessonCreateSchema,
  lessonUpdateSchema,
  moduleCreateSchema,
  moduleUpdateSchema,
  questionSchema,
  quizCreateSchema,
  quizUpdateSchema,
  userUpdateSchema,
  vocabularyCreateSchema,
  vocabularyUpdateSchema
} from "./schemas.js";

/**
 * Admin surface. Every route below sits behind `requireAuth` + `requireRole("admin")`, so an
 * anonymous request is 401 and a learner is 403 before any handler runs. Reads return drafts as well
 * as published content — that is the difference between this router and the catalogue.
 */
export function createAdminRouter({ repo }: { repo: Repository }): Router {
  const router = Router();
  const service = createAdminService({ repo });

  router.use(requireAuth, requireRole("admin"));


  router.get("/overview", async (_req, res, next) => {
    try {
      res.json({ data: await service.overview() });
    } catch (error) {
      next(error);
    }
  });

  router.get("/users", async (_req, res, next) => {
    try {
      res.json({ data: { users: await service.listUsers() } });
    } catch (error) {
      next(error);
    }
  });

  router.patch("/users/:id", body(userUpdateSchema), async (req, res, next) => {
    try {
      const user = await service.updateUser(req.currentUser!.id, req.params.id, req.body);
      res.json({ data: { user } });
    } catch (error) {
      next(error);
    }
  });

  router.get("/courses", async (_req, res, next) => {
    try {
      res.json({ data: { courses: await service.listCourses() } });
    } catch (error) {
      next(error);
    }
  });

  router.post("/courses", body(courseCreateSchema), async (req, res, next) => {
    try {
      res.status(201).json({ data: { course: await service.createCourse(req.body) } });
    } catch (error) {
      next(error);
    }
  });

  router.get("/courses/:id", async (req, res, next) => {
    try {
      res.json({ data: { course: await service.courseDetail(req.params.id) } });
    } catch (error) {
      next(error);
    }
  });

  router.patch("/courses/:id", body(courseUpdateSchema), async (req, res, next) => {
    try {
      res.json({ data: { course: await service.updateCourse(req.params.id, req.body) } });
    } catch (error) {
      next(error);
    }
  });

  router.post("/courses/:id/modules", body(moduleCreateSchema), async (req, res, next) => {
    try {
      res.status(201).json({ data: { module: await service.createModule(req.params.id, req.body) } });
    } catch (error) {
      next(error);
    }
  });

  router.patch("/modules/:id", body(moduleUpdateSchema), async (req, res, next) => {
    try {
      res.json({ data: { module: await service.updateModule(req.params.id, req.body) } });
    } catch (error) {
      next(error);
    }
  });

  router.post("/lessons", body(lessonCreateSchema), async (req, res, next) => {
    try {
      res.status(201).json({ data: { lesson: await service.createLessonInModule(req.body) } });
    } catch (error) {
      next(error);
    }
  });

  router.get("/lessons/:id", async (req, res, next) => {
    try {
      res.json({ data: { lesson: await service.lessonDetail(req.params.id) } });
    } catch (error) {
      next(error);
    }
  });

  router.patch("/lessons/:id", body(lessonUpdateSchema), async (req, res, next) => {
    try {
      res.json({ data: { lesson: await service.updateLesson(req.params.id, req.body) } });
    } catch (error) {
      next(error);
    }
  });

  router.post("/lessons/:id/vocabulary", body(vocabularyCreateSchema), async (req, res, next) => {
    try {
      res.status(201).json({ data: { vocabulary: await service.addVocabulary(req.params.id, req.body) } });
    } catch (error) {
      next(error);
    }
  });

  router.patch("/vocabulary/:id", body(vocabularyUpdateSchema), async (req, res, next) => {
    try {
      res.json({ data: { vocabulary: await service.updateVocabulary(req.params.id, req.body) } });
    } catch (error) {
      next(error);
    }
  });

  router.delete("/vocabulary/:id", async (req, res, next) => {
    try {
      await service.removeVocabulary(req.params.id);
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  router.post("/lessons/:id/grammar", body(grammarCreateSchema), async (req, res, next) => {
    try {
      res.status(201).json({ data: { grammar: await service.addGrammar(req.params.id, req.body) } });
    } catch (error) {
      next(error);
    }
  });

  router.patch("/grammar/:id", body(grammarUpdateSchema), async (req, res, next) => {
    try {
      res.json({ data: { grammar: await service.updateGrammar(req.params.id, req.body) } });
    } catch (error) {
      next(error);
    }
  });

  router.delete("/grammar/:id", async (req, res, next) => {
    try {
      await service.removeGrammar(req.params.id);
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  router.post("/lessons/:id/quiz", body(quizCreateSchema), async (req, res, next) => {
    try {
      res.status(201).json({ data: { quiz: await service.createQuiz(req.params.id, req.body) } });
    } catch (error) {
      next(error);
    }
  });

  router.patch("/quizzes/:id", body(quizUpdateSchema), async (req, res, next) => {
    try {
      res.json({ data: { quiz: await service.updateQuiz(req.params.id, req.body) } });
    } catch (error) {
      next(error);
    }
  });

  router.post("/quizzes/:id/questions", body(questionSchema), async (req, res, next) => {
    try {
      res.status(201).json({ data: { question: await service.addQuestion(req.params.id, req.body) } });
    } catch (error) {
      next(error);
    }
  });

  router.patch("/questions/:id", body(questionSchema), async (req, res, next) => {
    try {
      res.json({ data: { question: await service.updateQuestion(req.params.id, req.body) } });
    } catch (error) {
      next(error);
    }
  });

  router.delete("/questions/:id", async (req, res, next) => {
    try {
      await service.removeQuestion(req.params.id);
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  return router;
}
