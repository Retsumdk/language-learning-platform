export interface ValidationDetail {
  field: string;
  message: string;
}

/** Everything the API can say no with, in one type the screens can render honestly. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: ValidationDetail[];

  constructor(status: number, code: string, message: string, details: ValidationDetail[] = []) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }

  /** Field name → first message for that field, so a form can put the text beside the input. */
  fieldErrors(): Record<string, string> {
    const map: Record<string, string> = {};
    for (const detail of this.details) {
      if (!map[detail.field]) map[detail.field] = detail.message;
    }
    return map;
  }
}

export function messageOf(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return "Something went wrong. Please try again.";
}

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
}

interface ErrorBody {
  error?: { code?: string; message?: string; details?: ValidationDetail[] | Record<string, string> };
}

const normaliseDetails = (envelope: ErrorBody["error"]): ValidationDetail[] => {
  const raw = envelope?.details;
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  return Object.entries(raw).map(([field, message]) => ({ field, message: String(message) }));
};

/**
 * One place that knows the API's envelope: `{ data }` on success, `{ error: { code, message, details } }` on failure.
 * Cookies ride along on every call because sessions are httpOnly.
 */
export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: options.method ?? "GET",
      credentials: "same-origin",
      headers: {
        Accept: "application/json",
        ...(options.body === undefined ? {} : { "Content-Type": "application/json" })
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiError(0, "network_error", "We could not reach the server. Check your connection and try again.");
  }

  if (response.status === 204) return undefined as T;

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    const envelope = (body ?? {}) as ErrorBody;
    throw new ApiError(
      response.status,
      envelope.error?.code ?? "request_failed",
      envelope.error?.message ?? `The server answered ${response.status}.`,
      normaliseDetails(envelope.error)
    );
  }

  return ((body as { data?: T } | null)?.data ?? (undefined as T)) as T;
}
