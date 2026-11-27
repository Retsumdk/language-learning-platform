import { MemoryRepository } from "../../../backend/src/repo/memory.js";
import type { Repository, UserRecord } from "../../../backend/src/repo/types.js";
import type { ZodTypeAny } from "zod";
import { AppError } from "../../../backend/src/utils/errors.js";
import { RepoConflictError, RepoForeignKeyError } from "../../../backend/src/repo/errors.js";
import { createAuthService } from "../../../backend/src/modules/auth/service.js";
import { createCatalogService } from "../../../backend/src/modules/catalog/service.js";
import { createLessonsService } from "../../../backend/src/modules/lessons/service.js";
import { createQuizzesService } from "../../../backend/src/modules/quizzes/service.js";
import { createProgressService } from "../../../backend/src/modules/progress/service.js";
import { createAdminService } from "../../../backend/src/modules/admin/service.js";
import { toPublicUser } from "../../../backend/src/modules/users/presenter.js";
import { loginSchema, registerSchema, passwordSchema, profileSchema } from "../../../backend/src/modules/auth/schemas.js";
import { courseQuerySchema, preferenceSchema } from "../../../backend/src/modules/catalog/schemas.js";
import { lessonRefSchema } from "../../../backend/src/modules/progress/schemas.js";
import { submitQuizSchema } from "../../../backend/src/modules/quizzes/schemas.js";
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
} from "../../../backend/src/modules/admin/schemas.js";
import { restoreSnapshot, takeSnapshot, type Snapshot } from "./snapshot.js";
import baseSeed from "./seed.json";

/**
 * The deployed demo is a static site on GitHub Pages, so there is no server behind it. This module
 * answers `/api/*` from the browser by calling the *same* service layer the Express app calls:
 * validation, scoring, progress maths and the admin rules are the shipped code, not a lookalike.
 * The only substitutions are the ones a static host forces — a localStorage-backed repository, a
 * session id kept in localStorage instead of an httpOnly cookie, and no rate limiting (there is no
 * shared server to protect).
 */

const SNAPSHOT_KEY = "sayso.demo.snapshot.v1";
const SESSION_KEY = "sayso.demo.session.v1";

export const DEMO_ACTIVE = "sayso-demo";

let repo: MemoryRepository;
let currentUserId: string | null = null;

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function persist(): void {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(SNAPSHOT_KEY, JSON.stringify(takeSnapshot(repo)));
  } catch {
    // A full quota only costs the visitor their saved progress on reload; the session keeps working.
  }
}

function boot(): void {
  repo = new MemoryRepository();
  const store = storage();
  const saved = store?.getItem(SNAPSHOT_KEY);
  if (saved) {
    try {
      restoreSnapshot(repo, JSON.parse(saved) as Partial<Snapshot>);
    } catch {
      restoreSnapshot(repo, baseSeed as unknown as Partial<Snapshot>);
    }
  } else {
    restoreSnapshot(repo, baseSeed as unknown as Partial<Snapshot>);
    persist();
  }
  const session = store?.getItem(SESSION_KEY);
  if (session) currentUserId = session;
}

function signIn(sessionId: string, userId: string): void {
  void sessionId;
  currentUserId = userId;
  storage()?.setItem(SESSION_KEY, userId);
  persist();
}

function signOut(): void {
  currentUserId = null;
  storage()?.removeItem(SESSION_KEY);
}

export function resetDemoData(): void {
  const store = storage();
  store?.removeItem(SNAPSHOT_KEY);
  store?.removeItem(SESSION_KEY);
  currentUserId = null;
  boot();
}

const auth = () => createAuthService({ repo, sessions: { create: (userId: string) => ({ id: `demo-${userId}`, userId }), get: () => null, destroy: () => undefined } as never });
const catalog = () => createCatalogService({ repo });
const lessons = () => createLessonsService({ repo });
const quizzes = () => createQuizzesService({ repo });
const progress = () => createProgressService({ repo });
const admin = () => createAdminService({ repo });

interface Ctx {
  params: Record<string, string>;
  body: unknown;
  query: URLSearchParams;
  user: UserRecord | null;
}

type Reply = { status?: number; data?: unknown };

const ok = (data: unknown, status = 200): Reply => ({ status, data });

function needUser(ctx: Ctx): UserRecord {
  if (!ctx.user) throw AppError.unauthorized();
  return ctx.user;
}

function needAdmin(ctx: Ctx): UserRecord {
  const user = needUser(ctx);
  if (user.role !== "admin") throw AppError.forbidden();
  return user;
}

function parse<T extends ZodTypeAny>(schema: T, input: unknown, field = "(body)"): T["_output"] {
  const result = schema.safeParse(input);
  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
      field: issue.path.join(".") || field,
      message: issue.message
    }));
    throw AppError.badRequest("Please check the highlighted fields", details);
  }
  return result.data;
}

type Handler = (ctx: Ctx) => Promise<Reply> | Reply;
interface Route {
  method: string;
  pattern: RegExp;
  keys: string[];
  handler: Handler;
}

function route(method: string, path: string, handler: Handler): Route {
  const keys: string[] = [];
  const pattern = new RegExp(
    `^${path
      .split("/")
      .map((segment) => {
        if (!segment.startsWith(":")) return segment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        keys.push(segment.slice(1));
        return "([^/]+)";
      })
      .join("/")}$`
  );
  return { method, pattern, keys, handler };
}

const routes: Route[] = [
  route("GET", "/api/health", async () => {
    const health = await repo.health();
    return ok({ status: "ok", storage: "browser", demoMode: true, counts: health.counts, time: new Date().toISOString() });
  }),

  route("POST", "/api/auth/register", async (ctx) => {
    const input = parse(registerSchema, ctx.body);
    const signedIn = await auth().register(input);
    signIn(signedIn.sessionId, signedIn.user.id);
    return ok({ user: signedIn.user }, 201);
  }),
  route("POST", "/api/auth/login", async (ctx) => {
    const input = parse(loginSchema, ctx.body);
    const signedIn = await auth().login(input);
    signIn(signedIn.sessionId, signedIn.user.id);
    return ok({ user: signedIn.user });
  }),
  route("POST", "/api/auth/logout", () => {
    signOut();
    return ok({ signedOut: true });
  }),
  route("GET", "/api/auth/me", (ctx) => ok({ user: toPublicUser(needUser(ctx)) })),

  route("GET", "/api/languages", async () => ok({ languages: await catalog().listLanguages() })),
  route("GET", "/api/users/languages", async (ctx) => ok({ preferences: await catalog().listPreferences(needUser(ctx).id) })),
  route("POST", "/api/users/languages", async (ctx) => {
    const input = parse(preferenceSchema, ctx.body);
    const result = await catalog().savePreference(needUser(ctx).id, input);
    return ok({ preference: result.preference }, result.created ? 201 : 200);
  }),
  route("GET", "/api/courses", async (ctx) => {
    const filters = parse(courseQuerySchema, Object.fromEntries(ctx.query.entries()), "(query)");
    const result = await catalog().listCourses(filters, ctx.user ?? undefined);
    return ok({
      courses: result.courses,
      filters: {
        language: result.language ? { id: result.language.id, name: result.language.name, code: result.language.code } : null,
        level: filters.level ?? null
      }
    });
  }),
  route("GET", "/api/courses/:id", async (ctx) => ok({ course: await catalog().getCourse(ctx.params.id, ctx.user ?? undefined) })),

  route("GET", "/api/lessons/:id", async (ctx) => ok({ lesson: await lessons().getLesson(ctx.params.id, ctx.user ?? undefined) })),

  route("GET", "/api/quizzes/:id", async (ctx) => ok({ quiz: await quizzes().getQuiz(ctx.params.id, ctx.user ?? undefined) })),
  route("POST", "/api/quizzes/:id/submit", async (ctx) => {
    const input = parse(submitQuizSchema, ctx.body);
    const result = await quizzes().submit(ctx.params.id, needUser(ctx), input.answers);
    persist();
    return ok(result, 201);
  }),
  route("GET", "/api/quizzes/:id/results", async (ctx) => ok(await quizzes().results(ctx.params.id, needUser(ctx)))),

  route("GET", "/api/progress", async (ctx) => ok(await progress().overview(needUser(ctx)))),
  route("GET", "/api/progress/review", async (ctx) => ok(await progress().reviewDeck(needUser(ctx)))),
  route("POST", "/api/progress/complete", async (ctx) => {
    const input = parse(lessonRefSchema, ctx.body);
    const result = await progress().completeLesson(input.lessonId, needUser(ctx));
    persist();
    return ok(result, result.progress.updated ? 201 : 200);
  }),
  route("POST", "/api/progress/start", async (ctx) => {
    const input = parse(lessonRefSchema, ctx.body);
    const result = await progress().startLesson(input.lessonId, needUser(ctx));
    persist();
    return ok(result);
  }),

  route("GET", "/api/users/profile", (ctx) => ok({ user: toPublicUser(needUser(ctx)) })),
  route("PUT", "/api/users/profile", async (ctx) => {
    const input = parse(profileSchema, ctx.body);
    const user = await auth().updateProfile(needUser(ctx).id, input);
    persist();
    return ok({ user });
  }),
  route("PUT", "/api/users/password", async (ctx) => {
    const input = parse(passwordSchema, ctx.body);
    await auth().changePassword(needUser(ctx).id, `demo-${needUser(ctx).id}`, input);
    persist();
    return ok({ changed: true });
  }),

  route("GET", "/api/admin/overview", async (ctx) => {
    needAdmin(ctx);
    return ok(await admin().overview());
  }),
  route("GET", "/api/admin/users", async (ctx) => {
    needAdmin(ctx);
    return ok({ users: await admin().listUsers() });
  }),
  route("PATCH", "/api/admin/users/:id", async (ctx) => {
    const actor = needAdmin(ctx);
    const input = parse(userUpdateSchema, ctx.body);
    const user = await admin().updateUser(actor.id, ctx.params.id, input);
    persist();
    return ok({ user });
  }),
  route("GET", "/api/admin/courses", async (ctx) => {
    needAdmin(ctx);
    return ok({ courses: await admin().listCourses() });
  }),
  route("POST", "/api/admin/courses", async (ctx) => {
    needAdmin(ctx);
    const input = parse(courseCreateSchema, ctx.body);
    const course = await admin().createCourse(input);
    persist();
    return ok({ course }, 201);
  }),
  route("GET", "/api/admin/courses/:id", async (ctx) => {
    needAdmin(ctx);
    return ok({ course: await admin().courseDetail(ctx.params.id) });
  }),
  route("PATCH", "/api/admin/courses/:id", async (ctx) => {
    needAdmin(ctx);
    const input = parse(courseUpdateSchema, ctx.body);
    const course = await admin().updateCourse(ctx.params.id, input);
    persist();
    return ok({ course });
  }),
  route("POST", "/api/admin/courses/:id/modules", async (ctx) => {
    needAdmin(ctx);
    const input = parse(moduleCreateSchema, ctx.body);
    const module = await admin().createModule(ctx.params.id, input);
    persist();
    return ok({ module }, 201);
  }),
  route("PATCH", "/api/admin/modules/:id", async (ctx) => {
    needAdmin(ctx);
    const input = parse(moduleUpdateSchema, ctx.body);
    const module = await admin().updateModule(ctx.params.id, input);
    persist();
    return ok({ module });
  }),
  route("POST", "/api/admin/lessons", async (ctx) => {
    needAdmin(ctx);
    const input = parse(lessonCreateSchema, ctx.body);
    const lesson = await admin().createLessonInModule(input);
    persist();
    return ok({ lesson }, 201);
  }),
  route("GET", "/api/admin/lessons/:id", async (ctx) => {
    needAdmin(ctx);
    return ok({ lesson: await admin().lessonDetail(ctx.params.id) });
  }),
  route("PATCH", "/api/admin/lessons/:id", async (ctx) => {
    needAdmin(ctx);
    const input = parse(lessonUpdateSchema, ctx.body);
    const lesson = await admin().updateLesson(ctx.params.id, input);
    persist();
    return ok({ lesson });
  }),
  route("POST", "/api/admin/lessons/:id/vocabulary", async (ctx) => {
    needAdmin(ctx);
    const input = parse(vocabularyCreateSchema, ctx.body);
    const vocabulary = await admin().addVocabulary(ctx.params.id, input);
    persist();
    return ok({ vocabulary }, 201);
  }),
  route("PATCH", "/api/admin/vocabulary/:id", async (ctx) => {
    needAdmin(ctx);
    const input = parse(vocabularyUpdateSchema, ctx.body);
    const vocabulary = await admin().updateVocabulary(ctx.params.id, input);
    persist();
    return ok({ vocabulary });
  }),
  route("DELETE", "/api/admin/vocabulary/:id", async (ctx) => {
    needAdmin(ctx);
    await admin().removeVocabulary(ctx.params.id);
    persist();
    return { status: 204 };
  }),
  route("POST", "/api/admin/lessons/:id/grammar", async (ctx) => {
    needAdmin(ctx);
    const input = parse(grammarCreateSchema, ctx.body);
    const grammar = await admin().addGrammar(ctx.params.id, input);
    persist();
    return ok({ grammar }, 201);
  }),
  route("PATCH", "/api/admin/grammar/:id", async (ctx) => {
    needAdmin(ctx);
    const input = parse(grammarUpdateSchema, ctx.body);
    const grammar = await admin().updateGrammar(ctx.params.id, input);
    persist();
    return ok({ grammar });
  }),
  route("DELETE", "/api/admin/grammar/:id", async (ctx) => {
    needAdmin(ctx);
    await admin().removeGrammar(ctx.params.id);
    persist();
    return { status: 204 };
  }),
  route("POST", "/api/admin/lessons/:id/quiz", async (ctx) => {
    needAdmin(ctx);
    const input = parse(quizCreateSchema, ctx.body);
    const quiz = await admin().createQuiz(ctx.params.id, input);
    persist();
    return ok({ quiz }, 201);
  }),
  route("PATCH", "/api/admin/quizzes/:id", async (ctx) => {
    needAdmin(ctx);
    const input = parse(quizUpdateSchema, ctx.body);
    const quiz = await admin().updateQuiz(ctx.params.id, input);
    persist();
    return ok({ quiz });
  }),
  route("POST", "/api/admin/quizzes/:id/questions", async (ctx) => {
    needAdmin(ctx);
    const input = parse(questionSchema, ctx.body);
    const question = await admin().addQuestion(ctx.params.id, input);
    persist();
    return ok({ question }, 201);
  }),
  route("PATCH", "/api/admin/questions/:id", async (ctx) => {
    needAdmin(ctx);
    const input = parse(questionSchema, ctx.body);
    const question = await admin().updateQuestion(ctx.params.id, input);
    persist();
    return ok({ question });
  }),
  route("DELETE", "/api/admin/questions/:id", async (ctx) => {
    needAdmin(ctx);
    await admin().removeQuestion(ctx.params.id);
    persist();
    return { status: 204 };
  })
];

function json(payload: unknown, status: number): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" }
  });
}

function failure(error: unknown): Response {
  if (error instanceof AppError) {
    const body: Record<string, unknown> = { code: error.code, message: error.message };
    if (error.details) body.details = error.details;
    return json({ error: body }, error.status);
  }
  if (error instanceof RepoConflictError) {
    return json(
      { error: { code: "conflict", message: `That ${error.field} is already taken`, details: [{ field: error.field, message: `That ${error.field} is already taken` }] } },
      409
    );
  }
  if (error instanceof RepoForeignKeyError) {
    return json(
      { error: { code: "validation_failed", message: `Unknown reference: ${error.field}`, details: [{ field: error.field, message: "Choose an existing value" }] } },
      400
    );
  }
  console.error("[demo api]", error);
  return json({ error: { code: "internal_error", message: "Something went wrong on our side" } }, 500);
}

async function currentUser(): Promise<UserRecord | null> {
  if (!currentUserId) return null;
  const found = await repo.users.findById(currentUserId);
  if (!found || found.disabled) {
    signOut();
    return null;
  }
  return found;
}

async function handle(request: Request, url: URL): Promise<Response> {
  const method = request.method.toUpperCase();
  const bare = url.pathname.replace(/\/+$/, "") || "/";
  const match = routes.find((candidate) => candidate.method === method && candidate.pattern.test(bare));
  if (!match) {
    return json({ error: { code: "not_found", message: `No route for ${method} ${bare}` } }, 404);
  }
  const values = match.pattern.exec(bare)!.slice(1);
  const params: Record<string, string> = {};
  match.keys.forEach((key, index) => {
    params[key] = decodeURIComponent(values[index] ?? "");
  });
  let body: unknown = null;
  if (method !== "GET" && method !== "DELETE") {
    const text = await request.text();
    if (text) {
      try {
        body = JSON.parse(text);
      } catch {
        return json({ error: { code: "validation_failed", message: "Request body is not valid JSON" } }, 400);
      }
    }
  }
  try {
    const reply = await match.handler({ params, body, query: url.searchParams, user: await currentUser() });
    if (reply.status === 204) return new Response(null, { status: 204 });
    return json({ data: reply.data }, reply.status ?? 200);
  } catch (error) {
    return failure(error);
  }
}

/** Replaces `fetch` for same-origin `/api/` calls only; every other request goes to the network. */
export function installDemoApi(): void {
  boot();
  const original = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const request = input instanceof Request ? input : new Request(input, init);
    const url = new URL(request.url, window.location.href);
    if (url.origin === window.location.origin && url.pathname.startsWith("/api/")) {
      return handle(request, url);
    }
    return original(input, init);
  };
}

export const demoRepository = (): Repository => repo;
