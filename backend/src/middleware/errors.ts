import type { ErrorRequestHandler, RequestHandler } from "express";
import { AppError } from "../utils/errors.js";
import { RepoConflictError, RepoForeignKeyError } from "../repo/errors.js";

/** Storage adapters raise their own errors; the API only ever speaks the documented status codes. */
export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (error instanceof RepoConflictError) {
    return new AppError(409, "conflict", `That ${error.field} is already taken`, [
      { field: error.field, message: `That ${error.field} is already taken` }
    ]);
  }
  if (error instanceof RepoForeignKeyError) {
    return AppError.badRequest(`Unknown reference: ${error.field}`, [
      { field: error.field, message: "Choose an existing value" }
    ]);
  }
  if (error instanceof SyntaxError && "body" in error) {
    return AppError.badRequest("Request body is not valid JSON");
  }
  return new AppError(500, "internal_error", "Something went wrong on our side");
}

export const notFound: RequestHandler = (req, res) => {
  res.status(404).json({ error: { code: "not_found", message: `No route for ${req.method} ${req.path}` } });
};

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  const appError = toAppError(error);
  const body: Record<string, unknown> = { code: appError.code, message: appError.message };
  if (appError.details) body.details = appError.details;
  if (appError.status >= 500 && process.env.NODE_ENV !== "test") {
    console.error(appError.code, error instanceof Error ? error.stack : error);
  }
  res.status(appError.status).json({ error: body });
};
