import type { RequestHandler } from "express";
import type { ZodTypeAny } from "zod";
import { AppError } from "../utils/errors.js";

/** Parses and *replaces* req.body so downstream code only sees validated, typed values. */
export function body<T extends ZodTypeAny>(schema: T): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join(".") || "(body)",
        message: issue.message
      }));
      next(AppError.badRequest("Please check the highlighted fields", details));
      return;
    }
    req.body = result.data;
    next();
  };
}

export function query<T extends ZodTypeAny>(schema: T): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join(".") || "(query)",
        message: issue.message
      }));
      next(AppError.badRequest("Invalid query parameters", details));
      return;
    }
    res_locals_query(req, result.data);
    next();
  };
}

function res_locals_query(req: Parameters<RequestHandler>[0], data: unknown): void {
  Object.defineProperty(req, "validatedQuery", { value: data, writable: true, configurable: true });
}
