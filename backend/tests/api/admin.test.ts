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

async function signIn(app: Express, email: string) {
  const agent = request.agent(app);
  const response = await agent.post("/api/auth/login").send({ email, password: "Password123!" });
  expect(response.status).toBe(200);
  return agent;
}

const STUDENT = "student@example.com";
const ADMIN = "admin@example.com";
const COURSE = "course_es_a1";
const MODULE = "mod_es_a1_1";
const LESSON = "lesson_es_a1_01";

/** Every admin endpoint the screens call, so one table proves the guard covers all of them. */
const GUARDED: Array<[string, string, unknown?]> = [
  ["get", "/api/admin/overview"],
  ["get", "/api/admin/users"],
  ["patch", "/api/admin/users/somebody", { role: "admin" }],
  ["get", "/api/admin/courses"],
  ["post", "/api/admin/courses", { languageId: "lang_es", title: "A course", level: "A1" }],
  ["get", `/api/admin/courses/${COURSE}`],
  ["patch", `/api/admin/courses/${COURSE}`, { title: "Renamed" }],
  ["post", `/api/admin/courses/${COURSE}/modules`, { title: "A module" }],
  ["patch", `/api/admin/modules/${MODULE}`, { title: "Renamed" }],
  ["post", "/api/admin/lessons", { moduleId: MODULE, title: "A lesson" }],
  ["get", `/api/admin/lessons/${LESSON}`],
  ["patch", `/api/admin/lessons/${LESSON}`, { title: "Renamed" }],
  ["post", `/api/admin/lessons/${LESSON}/vocabulary`, { word: "hola", translation: "hello" }],
  ["patch", "/api/admin/vocabulary/somebody", { translation: "hi" }],
  ["delete", "/api/admin/vocabulary/somebody"],
  ["post", `/api/admin/lessons/${LESSON}/grammar`, { title: "Agreement", explanation: "Adjectives agree." }],
  ["patch", "/api/admin/grammar/somebody", { title: "Renamed" }],
  ["delete", "/api/admin/grammar/somebody"],
  ["post", `/api/admin/lessons/${LESSON}/quiz`, { title: "A quiz" }],
  ["patch", "/api/admin/quizzes/lesson_es_a1_01_quiz", { passingScore: 80 }],
  ["post", "/api/admin/quizzes/lesson_es_a1_01_quiz/questions", { questionText: "?", questionType: "true_false", answers: [] }],
  ["patch", "/api/admin/questions/lesson_es_a1_01_q1", { questionText: "?", questionType: "true_false", answers: [] }],
  ["delete", "/api/admin/questions/lesson_es_a1_01_q1"]
];

describe("admin guard", () => {
  it("answers 401 to an anonymous caller on every admin route", async () => {
    const { app } = await harness();
    for (const [method, path, body] of GUARDED) {
      const call = (request(app) as unknown as Record<string, (p: string) => request.Test>)[method](path);
      const response = body === undefined ? await call : await call.send(body as object);
      expect(response.status, `${method.toUpperCase()} ${path}`).toBe(401);
    }
  });

  it("answers 403 to a signed-in student on every admin route and changes nothing", async () => {
    const { app, repo } = await harness();
    const student = await signIn(app, STUDENT);
    for (const [method, path, body] of GUARDED) {
      const call = (student as unknown as Record<string, (p: string) => request.Test>)[method](path);
      const response = body === undefined ? await call : await call.send(body as object);
      expect(response.status, `${method.toUpperCase()} ${path}`).toBe(403);
    }
    const health = await repo.health();
    expect(health.counts.courses).toBe(4);
    expect(health.counts.questions).toBeGreaterThan(0);
    expect((await repo.courses.findById(COURSE))?.title).toBe("Spanish for beginners");
  });
});

describe("GET /api/admin/overview", () => {
  it("counts the catalogue and the accounts", async () => {
    const { app } = await harness();
    const admin = await signIn(app, ADMIN);
    const response = await admin.get("/api/admin/overview");
    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      activeLanguages: 4,
      publishedCourses: 4,
      adminCount: 1,
      studentCount: 1
    });
    expect(response.body.data.counts.lessons).toBe(9);
  });
});

describe("admin courses", () => {
  it("creates a draft course that students cannot see until it is published", async () => {
    const { app } = await harness();
    const admin = await signIn(app, ADMIN);
    const created = await admin
      .post("/api/admin/courses")
      .send({ languageId: "lang_es", title: "Spanish for the café", level: "A2", description: "Order with confidence." });
    expect(created.status).toBe(201);
    const id = created.body.data.course.id as string;
    expect(created.body.data.course).toMatchObject({ isPublished: false, level: "A2" });

    const hidden = await request(app).get(`/api/courses/${id}`);
    expect(hidden.status).toBe(404);

    const published = await admin.patch(`/api/admin/courses/${id}`).send({ isPublished: true });
    expect(published.status).toBe(200);
    expect(published.body.data.course.isPublished).toBe(true);

    const visible = await request(app).get(`/api/courses/${id}`);
    expect(visible.status).toBe(200);
    expect(visible.body.data.course.title).toBe("Spanish for the café");
  });

  it("shows a published edit to a student on the very next read", async () => {
    const { app } = await harness();
    const admin = await signIn(app, ADMIN);
    await admin.patch(`/api/admin/courses/${COURSE}`).send({ title: "Spanish from zero", description: "Start here." });

    const student = await signIn(app, STUDENT);
    const list = await student.get("/api/courses");
    expect(list.status).toBe(200);
    expect(list.body.data.courses.map((course: { title: string }) => course.title)).toContain("Spanish from zero");

    const detail = await student.get(`/api/courses/${COURSE}`);
    expect(detail.body.data.course.description).toBe("Start here.");
  });

  it("rejects a course with no title or an unknown level, naming the field", async () => {
    const { app } = await harness();
    const admin = await signIn(app, ADMIN);
    const response = await admin.post("/api/admin/courses").send({ languageId: "lang_es", title: "   ", level: "C9" });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("validation_failed");
    const fields = response.body.error.details.map((detail: { field: string }) => detail.field);
    expect(fields).toEqual(expect.arrayContaining(["title", "level"]));
    expect(fields).not.toContain("languageId");
  });

  it("rejects an unknown language as a field-level 400, not a 500", async () => {
    const { app } = await harness();
    const admin = await signIn(app, ADMIN);
    const response = await admin.post("/api/admin/courses").send({ languageId: "lang_xx", title: "Nowhere", level: "A1" });
    expect(response.status).toBe(400);
    expect(response.body.error.details[0]).toMatchObject({ field: "languageId" });
  });

  it("lists every course, drafts included, with its lesson counts", async () => {
    const { app } = await harness();
    const admin = await signIn(app, ADMIN);
    const response = await admin.get("/api/admin/courses");
    expect(response.status).toBe(200);
    const spanish = response.body.data.courses.find((course: { id: string }) => course.id === COURSE);
    expect(spanish).toMatchObject({ moduleCount: 2, lessonCount: 6, publishedLessons: 6 });
    expect(spanish.language.code).toBe("es");
  });
});

describe("admin modules and lessons", () => {
  it("creates a module at the end of the course and edits its title and position", async () => {
    const { app } = await harness();
    const admin = await signIn(app, ADMIN);
    const created = await admin.post(`/api/admin/courses/${COURSE}/modules`).send({ title: "At the market" });
    expect(created.status).toBe(201);
    expect(created.body.data.module.orderNumber).toBe(3);

    const id = created.body.data.module.id as string;
    const edited = await admin.patch(`/api/admin/modules/${id}`).send({ title: "At the market and the pharmacy", orderNumber: 2 });
    expect(edited.status).toBe(200);
    expect(edited.body.data.module).toMatchObject({ title: "At the market and the pharmacy", orderNumber: 2 });
  });

  it("derives a new lesson's course from its module, so the browser cannot file it elsewhere (D-10)", async () => {
    const { app } = await harness();
    const admin = await signIn(app, ADMIN);
    const created = await admin.post("/api/admin/lessons").send({
      moduleId: "mod_es_a1_2",
      title: "At the pharmacy",
      objectives: ["Ask for medicine"],
      content: "Necesito algo para el dolor.",
      courseId: "course_fr_a1"
    });
    expect(created.status).toBe(201);
    expect(created.body.data.lesson).toMatchObject({
      courseId: COURSE,
      moduleId: "mod_es_a1_2",
      orderNumber: 7,
      isPublished: false
    });
  });

  it("keeps a new lesson out of the student's course page until it is published", async () => {
    const { app } = await harness();
    const admin = await signIn(app, ADMIN);
    const created = await admin.post("/api/admin/lessons").send({ moduleId: MODULE, title: "Numbers again" });
    const id = created.body.data.lesson.id as string;

    const student = await signIn(app, STUDENT);
    const before = await student.get(`/api/courses/${COURSE}`);
    expect(before.body.data.course.modules.flatMap((module: { lessons: unknown[] }) => module.lessons)).toHaveLength(6);

    const published = await admin.patch(`/api/admin/lessons/${id}`).send({ isPublished: true, title: "Numbers, again" });
    expect(published.status).toBe(200);

    const after = await student.get(`/api/courses/${COURSE}`);
    const lessons = after.body.data.course.modules.flatMap((module: { lessons: Array<{ id: string; title: string }> }) => module.lessons) as Array<{ id: string; title: string }>;
    expect(lessons).toHaveLength(7);
    expect(lessons.find((lesson: { id: string }) => lesson.id === id)?.title).toBe("Numbers, again");
  });

  it("refuses to move a lesson into another course's module", async () => {
    const { app } = await harness();
    const admin = await signIn(app, ADMIN);
    const otherCourse = await admin.post("/api/admin/courses").send({ languageId: "lang_fr", title: "French starter", level: "A1" });
    const otherModule = await admin
      .post(`/api/admin/courses/${otherCourse.body.data.course.id}/modules`)
      .send({ title: "First words" });
    const response = await admin
      .patch(`/api/admin/lessons/${LESSON}`)
      .send({ moduleId: otherModule.body.data.module.id });
    expect(response.status).toBe(400);
    expect(response.body.error.details[0].field).toBe("moduleId");
  });

  it("answers 404 for a lesson that does not exist", async () => {
    const { app } = await harness();
    const admin = await signIn(app, ADMIN);
    expect((await admin.patch("/api/admin/lessons/nope").send({ title: "Ghost" })).status).toBe(404);
    expect((await admin.get("/api/admin/lessons/nope")).status).toBe(404);
  });
});

describe("admin lesson content", () => {
  it("adds a word, edits it, and removes it again", async () => {
    const { app } = await harness();
    const admin = await signIn(app, ADMIN);
    const created = await admin
      .post(`/api/admin/lessons/${LESSON}/vocabulary`)
      .send({ word: "hasta mañana", translation: "see you tomorrow", example: "Hasta mañana, señora." });
    expect(created.status).toBe(201);
    const id = created.body.data.vocabulary.id as string;

    const edited = await admin.patch(`/api/admin/vocabulary/${id}`).send({ translation: "good day" });
    expect(edited.status).toBe(200);
    expect(edited.body.data.vocabulary.translation).toBe("good day");

    const lesson = await request(app).get(`/api/lessons/${LESSON}`);
    expect(lesson.status).toBe(200);
    expect(lesson.body.data.lesson.vocabulary.map((word: { word: string }) => word.word)).toContain("hasta mañana");

    const removed = await admin.delete(`/api/admin/vocabulary/${id}`);
    expect(removed.status).toBe(204);

    const after = await request(app).get(`/api/lessons/${LESSON}`);
    expect(after.body.data.lesson.vocabulary.map((word: { word: string }) => word.word)).not.toContain("hasta mañana");
    expect((await admin.delete(`/api/admin/vocabulary/${id}`)).status).toBe(404);
  });

  it("adds a grammar topic and shows it on the lesson page", async () => {
    const { app } = await harness();
    const admin = await signIn(app, ADMIN);
    const created = await admin
      .post(`/api/admin/lessons/${LESSON}/grammar`)
      .send({ title: "Greetings by time of day", explanation: "Use hasta mañana before noon.", rules: ["Mañana → días"], examples: ["Buenos días"] });
    expect(created.status).toBe(201);
    const id = created.body.data.grammar.id as string;

    const lesson = await request(app).get(`/api/lessons/${LESSON}`);
    const topics = lesson.body.data.lesson.grammar ?? lesson.body.data.lesson.grammarTopics;
    expect(topics.map((topic: { title: string }) => topic.title)).toContain("Greetings by time of day");

    expect((await admin.delete(`/api/admin/grammar/${id}`)).status).toBe(204);
  });

  it("creates at most one quiz per lesson and edits its pass mark, which students then see", async () => {
    const { app } = await harness();
    const admin = await signIn(app, ADMIN);
    const duplicate = await admin.post(`/api/admin/lessons/${LESSON}/quiz`).send({ title: "Second quiz" });
    expect(duplicate.status).toBe(409);

    const edited = await admin.patch("/api/admin/quizzes/lesson_es_a1_01_quiz").send({ passingScore: 80, title: "Greetings check" });
    expect(edited.status).toBe(200);

    const seen = await request(app).get("/api/quizzes/lesson_es_a1_01_quiz");
    expect(seen.body.data.quiz).toMatchObject({ passingScore: 80, title: "Greetings check" });
  });

  it("creates a quiz on a lesson that has none", async () => {
    const { app, repo } = await harness();
    const admin = await signIn(app, ADMIN);
    const lesson = await admin.post("/api/admin/lessons").send({ moduleId: MODULE, title: "A quizless lesson" });
    const id = lesson.body.data.lesson.id as string;
    const created = await admin.post(`/api/admin/lessons/${id}/quiz`).send({ title: "First check", passingScore: 60 });
    expect(created.status).toBe(201);
    expect(created.body.data.quiz).toMatchObject({ lessonId: id, passingScore: 60 });
    expect((await repo.quizzes.findByLesson(id))?.title).toBe("First check");
  });

  it("adds a question with its answer key, keeps the key admin-only, and shows the question to students", async () => {
    const { app } = await harness();
    const admin = await signIn(app, ADMIN);
    const created = await admin.post("/api/admin/quizzes/lesson_es_a1_01_quiz/questions").send({
      questionText: "Which farewell is used for tomorrow?",
      questionType: "multiple_choice",
      points: 2,
      answers: [
        { answerText: "Hasta mañana", isCorrect: true },
        { answerText: "Buenas tardes", isCorrect: false }
      ]
    });
    expect(created.status).toBe(201);
    expect(created.body.data.question.answers.filter((answer: { isCorrect: boolean }) => answer.isCorrect)).toHaveLength(1);

    const student = await request(app).get("/api/quizzes/lesson_es_a1_01_quiz");
    expect(student.status).toBe(200);
    expect(JSON.stringify(student.body)).not.toContain("isCorrect");
    expect(student.body.data.quiz.questionCount).toBe(5);

    const adminDetail = await admin.get(`/api/admin/lessons/${LESSON}`);
    const question = adminDetail.body.data.lesson.quiz.questions.find(
      (row: { questionText: string }) => row.questionText === "Which farewell is used for tomorrow?"
    );
    expect(question.points).toBe(2);
    expect(question.answers).toHaveLength(2);
    expect(question.answers[0]).toHaveProperty("isCorrect", true);
  });

  it("rejects a question whose key cannot be marked: two right answers, or none", async () => {
    const { app } = await harness();
    const admin = await signIn(app, ADMIN);
    const base = { questionText: "Pick one", questionType: "multiple_choice" as const };

    const twoRight = await admin.post("/api/admin/quizzes/lesson_es_a1_01_quiz/questions").send({
      ...base,
      answers: [
        { answerText: "a", isCorrect: true },
        { answerText: "b", isCorrect: true }
      ]
    });
    expect(twoRight.status).toBe(400);
    expect(twoRight.body.error.details[0].field).toBe("answers");

    const noneRight = await admin.post("/api/admin/quizzes/lesson_es_a1_01_quiz/questions").send({
      ...base,
      answers: [
        { answerText: "a", isCorrect: false },
        { answerText: "b", isCorrect: false }
      ]
    });
    expect(noneRight.status).toBe(400);

    const oneOption = await admin.post("/api/admin/quizzes/lesson_es_a1_01_quiz/questions").send({
      ...base,
      answers: [{ answerText: "a", isCorrect: true }]
    });
    expect(oneOption.status).toBe(400);

    const noKey = await admin.post("/api/admin/quizzes/lesson_es_a1_01_quiz/questions").send({ ...base, answers: [] });
    expect(noKey.status).toBe(400);
    expect(noKey.body.error.details[0].field).toBe("answers");
  });

  it("requires a match key on every matching pair and none on a multiple choice", async () => {
    const { app } = await harness();
    const admin = await signIn(app, ADMIN);
    const matching = await admin.post("/api/admin/quizzes/lesson_es_a1_01_quiz/questions").send({
      questionText: "Match the pairs",
      questionType: "matching",
      answers: [
        { answerText: "hola", isCorrect: true, matchKey: "hello" },
        { answerText: "adiós", isCorrect: false }
      ]
    });
    expect(matching.status).toBe(400);
    expect(matching.body.error.details[0].field).toBe("answers");

    const choice = await admin.post("/api/admin/quizzes/lesson_es_a1_01_quiz/questions").send({
      questionText: "Which is hello?",
      questionType: "multiple_choice",
      answers: [
        { answerText: "hola", isCorrect: true, matchKey: "hello" },
        { answerText: "adiós", isCorrect: false }
      ]
    });
    expect(choice.status).toBe(400);
  });

  it("edits a question's text and key, then deletes the question and its key together", async () => {
    const { app, repo } = await harness();
    const admin = await signIn(app, ADMIN);
    const questionId = "lesson_es_a1_01_q1";

    const edited = await admin.patch(`/api/admin/questions/${questionId}`).send({
      questionText: "How do you say hello?",
      questionType: "multiple_choice",
      points: 3,
      answers: [
        { answerText: "hola", isCorrect: true },
        { answerText: "adiós", isCorrect: false },
        { answerText: "gracias", isCorrect: false }
      ]
    });
    expect(edited.status).toBe(200);
    expect(edited.body.data.question).toMatchObject({ questionText: "How do you say hello?", points: 3 });

    const quiz = await request(app).get("/api/quizzes/lesson_es_a1_01_quiz");
    const served = quiz.body.data.quiz.questions.find((question: { id: string }) => question.id === questionId);
    expect(served.questionText).toBe("How do you say hello?");
    expect(served.options).toHaveLength(3);

    const removed = await admin.delete(`/api/admin/questions/${questionId}`);
    expect(removed.status).toBe(204);
    expect(await repo.answers.listByQuestion(questionId)).toHaveLength(0);
    const after = await request(app).get("/api/quizzes/lesson_es_a1_01_quiz");
    expect(after.body.data.quiz.questionCount).toBe(3);
  });

  it("serves the whole lesson record, answer key included, to an admin and never to a student", async () => {
    const { app } = await harness();
    const admin = await signIn(app, ADMIN);
    const detail = await admin.get(`/api/admin/lessons/${LESSON}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.lesson.vocabulary).toHaveLength(5);
    expect(detail.body.data.lesson.quiz.questions[0].answers.some((answer: { isCorrect: boolean }) => answer.isCorrect)).toBe(true);
    expect(detail.body.data.lesson.course).toMatchObject({ id: COURSE, title: "Spanish for beginners" });

    const student = await signIn(app, STUDENT);
    const studentView = await student.get(`/api/lessons/${LESSON}`);
    expect(JSON.stringify(studentView.body)).not.toContain("isCorrect");
  });
});

describe("admin users", () => {
  it("lists accounts with their activity", async () => {
    const { app } = await harness();
    const admin = await signIn(app, ADMIN);
    const response = await admin.get("/api/admin/users");
    expect(response.status).toBe(200);
    const student = response.body.data.users.find((user: { email: string }) => user.email === STUDENT);
    expect(student).toMatchObject({ role: "student", disabled: false, completedLessons: 0, attempts: 0 });
    expect(JSON.stringify(response.body)).not.toContain("passwordHash");
  });

  it("promotes a student, and a disabled account can no longer sign in", async () => {
    const { app } = await harness();
    const admin = await signIn(app, ADMIN);
    const listed = await admin.get("/api/admin/users");
    const studentId = listed.body.data.users.find((user: { email: string }) => user.email === STUDENT).id as string;

    const promoted = await admin.patch(`/api/admin/users/${studentId}`).send({ role: "admin" });
    expect(promoted.status).toBe(200);
    expect(promoted.body.data.user.role).toBe("admin");

    const promotedAgent = await signIn(app, STUDENT);
    expect((await promotedAgent.get("/api/admin/overview")).status).toBe(200);

    const disabled = await admin.patch(`/api/admin/users/${studentId}`).send({ disabled: true });
    expect(disabled.status).toBe(200);
    const refused = await request(app).post("/api/auth/login").send({ email: STUDENT, password: "Password123!" });
    expect(refused.status).toBe(401);
  });

  it("refuses to demote or disable the last active admin, including yourself", async () => {
    const { app } = await harness();
    const admin = await signIn(app, ADMIN);
    const listed = await admin.get("/api/admin/users");
    const adminId = listed.body.data.users.find((user: { email: string }) => user.email === ADMIN).id as string;

    const selfDemote = await admin.patch(`/api/admin/users/${adminId}`).send({ role: "student" });
    expect(selfDemote.status).toBe(400);
    expect(selfDemote.body.error.details[0].field).toBe("role");

    const selfDisable = await admin.patch(`/api/admin/users/${adminId}`).send({ disabled: true });
    expect(selfDisable.status).toBe(400);

    expect((await admin.patch("/api/admin/users/nope").send({ disabled: true })).status).toBe(404);
  });

  it("rejects a role that is not student or admin", async () => {
    const { app } = await harness();
    const admin = await signIn(app, ADMIN);
    const listed = await admin.get("/api/admin/users");
    const studentId = listed.body.data.users.find((user: { email: string }) => user.email === STUDENT).id as string;
    const response = await admin.patch(`/api/admin/users/${studentId}`).send({ role: "superuser" });
    expect(response.status).toBe(400);
    expect(response.body.error.details[0].field).toBe("role");
  });
});
