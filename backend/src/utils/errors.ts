/** The only error shape the API returns: { error: { code, message } }. */
export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;

  constructor(status: number, code: string, message: string, details: unknown = null) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.details = details;
  }

  static badRequest(message: string, details: unknown = null): AppError {
    return new AppError(400, "validation_failed", message, details);
  }

  static unauthorized(message = "Authentication required"): AppError {
    return new AppError(401, "unauthenticated", message);
  }

  static forbidden(message = "You do not have access to this resource"): AppError {
    return new AppError(403, "forbidden", message);
  }

  static notFound(message = "Not found"): AppError {
    return new AppError(404, "not_found", message);
  }

  static conflict(message: string): AppError {
    return new AppError(409, "conflict", message);
  }

  static tooMany(message = "Too many attempts, try again later"): AppError {
    return new AppError(429, "rate_limited", message);
  }
}
