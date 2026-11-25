import { Router } from "express";
import type { Repository } from "../../repo/types.js";
import { body, query } from "../../middleware/validate.js";
import { requireAuth } from "../../middleware/session.js";
import { createCatalogService } from "./service.js";
import { courseQuerySchema, preferenceSchema } from "./schemas.js";
import type { CourseQuery } from "./schemas.js";

export interface CatalogRouterDeps {
  repo: Repository;
}

/**
 * Mounted at `/api`, so the paths read as the spec's own: /api/languages, /api/users/languages,
 * /api/courses and /api/courses/:id. Reading is public (a visitor can browse the catalogue);
 * saving a preference requires a session, because it writes.
 */
export function createCatalogRouter({ repo }: CatalogRouterDeps): Router {
  const router = Router();
  const service = createCatalogService({ repo });

  router.get("/languages", async (_req, res, next) => {
    try {
      res.json({ data: { languages: await service.listLanguages() } });
    } catch (error) {
      next(error);
    }
  });

  router.get("/users/languages", requireAuth, async (req, res, next) => {
    try {
      res.json({ data: { preferences: await service.listPreferences(req.currentUser!.id) } });
    } catch (error) {
      next(error);
    }
  });

  router.post("/users/languages", requireAuth, body(preferenceSchema), async (req, res, next) => {
    try {
      const result = await service.savePreference(req.currentUser!.id, req.body);
      res.status(result.created ? 201 : 200).json({ data: { preference: result.preference } });
    } catch (error) {
      next(error);
    }
  });

  router.get("/courses", query(courseQuerySchema), async (req, res, next) => {
    try {
      const filters = (req as unknown as { validatedQuery: CourseQuery }).validatedQuery;
      const result = await service.listCourses(filters, req.currentUser);
      res.json({
        data: {
          courses: result.courses,
          filters: {
            language: result.language ? { id: result.language.id, name: result.language.name, code: result.language.code } : null,
            level: filters.level ?? null
          }
        }
      });
    } catch (error) {
      next(error);
    }
  });

  router.get("/courses/:id", async (req, res, next) => {
    try {
      res.json({ data: { course: await service.getCourse(req.params.id, req.currentUser) } });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
