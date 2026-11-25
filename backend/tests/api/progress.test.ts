import request from "supertest";
import type { Express } from "express";
import { describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { loadConfig } from "../../src/config.js";
import { MemoryRepository } from "../../src/repo/memory.js";
import { seedRepository } from "../../src/seed/seed.js";

interface Harness {
  app: Express;
  repo: MemoryRepository;
}

async function harness(): Promise<Harness> {
  const repo = await seedRepository(new MemoryRepository());
  const app = createApp({ config: loadConfig({ NODE_ENV: "test" }), repo });
  return { app, repo };
}

async function signIn(app: Express, email = "student@example.com") {
  const agent = request.agent(app);
  const response = await agent.post("/api/auth/login").send({ email, password: "Password123!" });
  expect(response.status).toBe(200);
  return agent;
}

const QUIZ = "lesson_es_a1_01_quiz";

/** Every correct pick for the seeded first quiz, expressed the way the browser sends them. */
const ALL_CORRECT = [
  { questionId: "lesson_es_a1_01_q1", answerId: "lesson_es_a1_01_q1_a1" },
  { questionId: "lesson_es_a1_01_q2", answerId: "lesson_es_a1_01_q2_a1" },
  { questionId: "lesson_es_a1_01_q3", value: "me" },
  { questionId: "lesson_es_a1_01_q4", answerId: "lesson_es_a1_01_q4_a1" }
];

const complete = (agent: ReturnType<typeof request.agent>, lessonId: string) =>
  agent.post("/api/progress/complete").send({ lessonId });

describe("GET /api/progress", () => {
  it("answers 401 without a session", async () => {
    const { app } = await harness();

    const response = await request(app).get("/api/progress");

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("unauthenticated");
  });

  it("lists every published lesson with its status and each course's share of completed lessons", async () => {
    const { app } = await harness();
    const student = await signIn(app);

    for (const lessonId of ["lesson_es_a1_01", "lesson_es_a1_02", "lesson_es_a1_03"]) {
      expect((await complete(student, lessonId)).status).toBe(201);
    }

    const response = await student.get("/api/progress");

    expect(response.status).toBe(200);
    const { summary, courses, lessons, attempts, learner } = response.body.data;
    expect(learner).toMatchObject({ firstName: "Dana" });
    // Three of the six published lessons, and the three unpublished stub lessons are not in the denominator.
    expect(summary).toEqual({ totalLessons: 6, completedLessons: 3, inProgressLessons: 0, percent: 50 });

    const spanish = courses.find((course: { id: string }) => course.id === "course_es_a1");
    expect(spanish).toMatchObject({
      title: "Spanish for beginners",
      level: "A1",
      language: { code: "es", name: "Spanish" },
      totalLessons: 6,
      completedLessons: 3,
      inProgressLessons: 0,
      percent: 50
    });
    // A published course whose lessons are all drafts is still listed, honestly at zero rather than hidden.
    const french = courses.find((course: { id: string }) => course.id === "course_fr_a1");
    expect(french).toMatchObject({ totalLessons: 0, completedLessons: 0, percent: 0 });

    expect(lessons).toHaveLength(6);
    const first = lessons.find((lesson: { id: string }) => lesson.id === "lesson_es_a1_01");
    expect(first).toMatchObject({ courseId: "course_es_a1", status: "completed" });
    expect(first.completedAt).toMatch(/Z$/);
    const fourth = lessons.find((lesson: { id: string }) => lesson.id === "lesson_es_a1_04");
    expect(fourth).toMatchObject({ status: "not_started", completedAt: null });
    expect(attempts).toEqual([]);
  });

  it("shows a lesson as in progress once it has been opened but not finished", async () => {
    const { app } = await harness();
    const student = await signIn(app);

    const started = await student.post("/api/progress/start").send({ lessonId: "lesson_es_a1_02" });
    expect(started.status).toBe(200);
    expect(started.body.data.progress).toMatchObject({ lessonId: "lesson_es_a1_02", status: "in_progress" });

    const response = await student.get("/api/progress");
    expect(response.body.data.summary).toEqual({
      totalLessons: 6,
      completedLessons: 0,
      inProgressLessons: 1,
      percent: 0
    });
    expect(
      response.body.data.lessons.find((lesson: { id: string }) => lesson.id === "lesson_es_a1_02")
    ).toMatchObject({ status: "in_progress", completedAt: null });
  });

  it("keeps one learner's progress out of another learner's dashboard", async () => {
    const { app } = await harness();
    const dana = await signIn(app);
    expect((await complete(dana, "lesson_es_a1_01")).status).toBe(201);

    const sam = request.agent(app);
    const registered = await sam.post("/api/auth/register").send({
      firstName: "Sam",
      lastName: "Ortiz",
      email: "sam@example.com",
      password: "Password123!"
    });
    expect(registered.status).toBe(201);

    const response = await sam.get("/api/progress");
    expect(response.status).toBe(200);
    expect(response.body.data.summary.completedLessons).toBe(0);
    expect(response.body.data.lessons.every((lesson: { status: string }) => lesson.status === "not_started")).toBe(true);
  });

  it("returns the last ten quiz attempts newest first, each with its lesson and course", async () => {
    const { app } = await harness();
    const student = await signIn(app);

    for (let attempt = 1; attempt <= 11; attempt += 1) {
      const submitted = await student.post(`/api/quizzes/${QUIZ}/submit`).send({ answers: ALL_CORRECT });
      expect(submitted.status).toBe(201);
    }

    const response = await student.get("/api/progress");
    const { attempts } = response.body.data;

    expect(attempts).toHaveLength(10);
    expect(attempts[0]).toMatchObject({
      quizId: QUIZ,
      quizTitle: "Check your understanding",
      lessonId: "lesson_es_a1_01",
      lessonTitle: "Greetings and introductions",
      courseId: "course_es_a1",
      courseTitle: "Spanish for beginners",
      score: 100,
      passed: true
    });
    const times = attempts.map((attempt: { completedAt: string }) => attempt.completedAt);
    expect([...times].sort().reverse()).toEqual(times);
  });

  it("leads with the learner's own language and reports that track's own total", async () => {
    const { app } = await harness();
    const student = await signIn(app);

    const saved = await student
      .post("/api/users/languages")
      .send({ languageId: "es", proficiencyLevel: "A1", learningGoal: "Travel" });
    expect(saved.status).toBe(201);
    expect((await complete(student, "lesson_es_a1_01")).status).toBe(201);

    const response = await student.get("/api/progress");

    expect(response.body.data.courses[0]).toMatchObject({ id: "course_es_a1" });
    expect(response.body.data.track).toMatchObject({
      language: { code: "es", name: "Spanish" },
      courses: 1,
      totalLessons: 6,
      completedLessons: 1,
      inProgressLessons: 0,
      percent: 16.7
    });
  });
});

describe("POST /api/progress/complete", () => {
  it("answers 401 anonymously and stores nothing", async () => {
    const { app } = await harness();

    const response = await request(app).post("/api/progress/complete").send({ lessonId: "lesson_es_a1_01" });

    expect(response.status).toBe(401);

    const student = await signIn(app);
    const overview = await student.get("/api/progress");
    expect(overview.body.data.summary.completedLessons).toBe(0);
  });

  it("refuses a body with no lesson id", async () => {
    const { app } = await harness();
    const student = await signIn(app);

    const response = await student.post("/api/progress/complete").send({ lessonId: "   " });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("validation_failed");
  });

  it("marks a lesson complete once, then keeps the first completion time", async () => {
    const { app } = await harness();
    const student = await signIn(app);

    const first = await complete(student, "lesson_es_a1_01");
    expect(first.status).toBe(201);
    expect(first.body.data.progress).toMatchObject({ lessonId: "lesson_es_a1_01", status: "completed", updated: true });
    expect(first.body.data.progress.completedAt).toMatch(/Z$/);
    expect(first.body.data.course).toMatchObject({
      id: "course_es_a1",
      totalLessons: 6,
      completedLessons: 1,
      percent: 16.7
    });

    const second = await complete(student, "lesson_es_a1_01");
    expect(second.status).toBe(200);
    expect(second.body.data.progress.updated).toBe(false);
    expect(second.body.data.progress.completedAt).toBe(first.body.data.progress.completedAt);
    expect(second.body.data.course).toMatchObject({ completedLessons: 1, percent: 16.7 });

    const overview = await student.get("/api/progress");
    expect(overview.body.data.summary).toEqual({
      totalLessons: 6,
      completedLessons: 1,
      inProgressLessons: 0,
      percent: 16.7
    });
  });

  it("answers 404 for an unknown, an unpublished, or a draft-course lesson", async () => {
    const { app, repo } = await harness();
    const student = await signIn(app);

    expect((await complete(student, "lesson_nope")).status).toBe(404);

    await repo.lessons.update("lesson_es_a1_02", { isPublished: false });
    expect((await complete(student, "lesson_es_a1_02")).status).toBe(404);

    await repo.courses.update("course_es_a1", { isPublished: false });
    expect((await complete(student, "lesson_es_a1_03")).status).toBe(404);

    const overview = await student.get("/api/progress");
    expect(overview.body.data.summary.completedLessons).toBe(0);
  });

  it("survives signing out and signing back in", async () => {
    const { app } = await harness();
    const student = await signIn(app);
    expect((await complete(student, "lesson_es_a1_01")).status).toBe(201);
    expect((await student.post("/api/auth/logout")).status).toBe(200);

    const again = await signIn(app);
    const overview = await again.get("/api/progress");

    expect(overview.body.data.summary.completedLessons).toBe(1);
    expect(
      overview.body.data.lessons.find((lesson: { id: string }) => lesson.id === "lesson_es_a1_01")
    ).toMatchObject({ status: "completed" });
  });

  it("moves the denominator when a lesson is unpublished", async () => {
    const { app, repo } = await harness();
    const student = await signIn(app);
    for (const lessonId of ["lesson_es_a1_01", "lesson_es_a1_02", "lesson_es_a1_03"]) {
      expect((await complete(student, lessonId)).status).toBe(201);
    }

    // Hiding a lesson the learner has not finished raises their share of what is actually open.
    await repo.lessons.update("lesson_es_a1_04", { isPublished: false });
    const afterDraft = await student.get("/api/progress");
    expect(afterDraft.body.data.summary).toEqual({
      totalLessons: 5,
      completedLessons: 3,
      inProgressLessons: 0,
      percent: 60
    });
    expect(afterDraft.body.data.lessons.map((lesson: { id: string }) => lesson.id)).not.toContain("lesson_es_a1_04");

    // Hiding a lesson they had finished takes it out of both the numerator and the denominator.
    await repo.lessons.update("lesson_es_a1_01", { isPublished: false });
    const afterDraft2 = await student.get("/api/progress");
    expect(afterDraft2.body.data.summary).toEqual({
      totalLessons: 4,
      completedLessons: 2,
      inProgressLessons: 0,
      percent: 50
    });
  });
});

describe("POST /api/progress/start", () => {
  it("never walks a finished lesson back to in progress", async () => {
    const { app } = await harness();
    const student = await signIn(app);
    const done = await complete(student, "lesson_es_a1_01");
    expect(done.status).toBe(201);

    const started = await student.post("/api/progress/start").send({ lessonId: "lesson_es_a1_01" });

    expect(started.status).toBe(200);
    expect(started.body.data.progress).toMatchObject({ status: "completed" });
    expect(started.body.data.progress.completedAt).toBe(done.body.data.progress.completedAt);
  });

  it("answers 401 anonymously and 404 for a lesson a student cannot open", async () => {
    const { app, repo } = await harness();
    expect((await request(app).post("/api/progress/start").send({ lessonId: "lesson_es_a1_01" })).status).toBe(401);

    const student = await signIn(app);
    await repo.lessons.update("lesson_es_a1_05", { isPublished: false });
    expect((await student.post("/api/progress/start").send({ lessonId: "lesson_es_a1_05" })).status).toBe(404);
  });
});

describe("GET /api/courses/:id completion flags", () => {
  it("tells a signed-in learner which lessons they have finished, and shows a visitor none", async () => {
    const { app } = await harness();
    const student = await signIn(app);
    expect((await complete(student, "lesson_es_a1_01")).status).toBe(201);

    const signedIn = await student.get("/api/courses/course_es_a1");
    expect(signedIn.status).toBe(200);
    const lessons = signedIn.body.data.course.modules.flatMap(
      (module: { lessons: Array<{ id: string; completed: boolean; status: string }> }) => module.lessons
    );
    expect(lessons.find((lesson: { id: string }) => lesson.id === "lesson_es_a1_01")).toMatchObject({
      completed: true,
      status: "completed"
    });
    expect(lessons.find((lesson: { id: string }) => lesson.id === "lesson_es_a1_02")).toMatchObject({
      completed: false,
      status: "not_started"
    });
    expect(signedIn.body.data.course.progress).toEqual({ totalLessons: 6, completedLessons: 1, inProgressLessons: 0, percent: 16.7 });

    const visitor = await request(app).get("/api/courses/course_es_a1");
    expect(visitor.status).toBe(200);
    const visitorLessons = visitor.body.data.course.modules.flatMap(
      (module: { lessons: Array<{ completed: boolean }> }) => module.lessons
    );
    expect(visitorLessons.every((lesson: { completed: boolean }) => lesson.completed === false)).toBe(true);
    expect(visitor.body.data.course.progress).toBeNull();
  });
});

describe("GET /api/lessons/:id progress", () => {
  it("shows the learner their own record and a visitor none", async () => {
    const { app } = await harness();
    const student = await signIn(app);
    await student.post("/api/progress/complete").send({ lessonId: "lesson_es_a1_02" }).expect(201);

    const finished = await student.get("/api/lessons/lesson_es_a1_02");
    expect(finished.status).toBe(200);
    expect(finished.body.data.lesson.progress).toMatchObject({ status: "completed" });
    expect(String(finished.body.data.lesson.progress.completedAt)).toMatch(/Z$/);

    const untouched = await student.get("/api/lessons/lesson_es_a1_03");
    expect(untouched.body.data.lesson.progress).toBeNull();

    const visitor = await request(app).get("/api/lessons/lesson_es_a1_02");
    expect(visitor.status).toBe(200);
    expect(visitor.body.data.lesson.progress).toBeNull();
  });
});

describe("GET /api/progress/review", () => {
  it("answers 401 without a session", async () => {
    const { app } = await harness();

    const response = await request(app).get("/api/progress/review");

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("unauthenticated");
  });

  it("has nothing to review before the learner starts a lesson", async () => {
    const { app } = await harness();
    const student = await signIn(app);

    const response = await student.get("/api/progress/review");

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({ source: "none", lessons: 0, words: 0, cards: [] });
  });

  it("builds the deck from lessons the learner has finished", async () => {
    const { app } = await harness();
    const student = await signIn(app);
    await student.post("/api/progress/complete").send({ lessonId: "lesson_es_a1_02" }).expect(201);

    const response = await student.get("/api/progress/review");

    expect(response.status).toBe(200);
    const deck = response.body.data;
    expect(deck.source).toBe("completed");
    expect(deck.lessons).toBe(1);
    expect(deck.words).toBe(5);
    expect(deck.cards.map((card: { word: string }) => card.word)).toEqual([
      "uno",
      "cinco",
      "diez",
      "¿cuánto cuesta?",
      "barato"
    ]);
    expect(deck.cards[0]).toMatchObject({
      translation: "one",
      definition: "The number 1",
      example: "Un café, por favor.",
      lesson: { id: "lesson_es_a1_02", title: "Numbers and prices" },
      course: { id: "course_es_a1", title: "Spanish for beginners" }
    });
  });

  it("offers the words of a lesson under way, and never an unpublished lesson's words", async () => {
    const { app, repo } = await harness();
    const student = await signIn(app);
    await student.post("/api/progress/start").send({ lessonId: "lesson_es_a1_03" }).expect(200);

    const underWay = await student.get("/api/progress/review");
    expect(underWay.body.data.source).toBe("in_progress");
    expect(underWay.body.data.words).toBe(5);
    expect(underWay.body.data.cards.every((card: { lesson: { id: string } }) => card.lesson.id === "lesson_es_a1_03")).toBe(true);

    // Withdraw the lesson: the deck follows the catalogue rather than the learner's history.
    await repo.lessons.update("lesson_es_a1_03", { isPublished: false });
    const withdrawn = await student.get("/api/progress/review");
    expect(withdrawn.body.data).toEqual({ source: "none", lessons: 0, words: 0, cards: [] });
  });
});
