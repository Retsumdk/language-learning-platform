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

describe("GET /api/lessons/:id", () => {
  it("returns everything a lesson screen needs for a published lesson", async () => {
    const { app } = await harness();

    const response = await request(app).get("/api/lessons/lesson_es_a1_01");

    expect(response.status).toBe(200);
    const lesson = response.body.data.lesson;
    expect(lesson).toMatchObject({
      id: "lesson_es_a1_01",
      title: "Greetings and introductions",
      orderNumber: 1,
      isPublished: true,
      course: { id: "course_es_a1", title: "Spanish for beginners", level: "A1", language: { code: "es" } },
      module: { id: "mod_es_a1_1", title: "First contact", orderNumber: 1 },
      quiz: { id: "lesson_es_a1_01_quiz", title: "Check your understanding", passingScore: 70, questionCount: 4 }
    });
    expect(lesson.content).toContain("buenos días");
    expect(lesson.objectives).toEqual([
      "Greet someone at any time of day",
      "Introduce yourself",
      "Ask and answer ¿Cómo te llamas?"
    ]);
    expect(lesson.completionCriteria).toContain("70%");
    expect(lesson.vocabulary).toHaveLength(5);
    expect(lesson.vocabulary[0]).toEqual({
      id: "lesson_es_a1_01_v1",
      word: "hola",
      translation: "hello",
      definition: "A general greeting at any time",
      example: "¡Hola! ¿Qué tal?",
      pronunciationUrl: null,
      imageUrl: null
    });
    expect(lesson.grammar).toHaveLength(1);
    expect(lesson.grammar[0]).toMatchObject({ title: "The verb llamarse" });
    expect(lesson.grammar[0].rules).toContain("me llamo — I am called");
    expect(lesson.grammar[0].examples).toContain("Me llamo Luis.");
  });

  it("never ships the quiz answer key with the lesson", async () => {
    const { app } = await harness();

    const response = await request(app).get("/api/lessons/lesson_es_a1_01");

    expect(response.status).toBe(200);
    const body = JSON.stringify(response.body);
    expect(body).not.toContain("isCorrect");
    expect(body).not.toContain("answerText");
    expect(body).not.toContain("matchKey");
    expect(response.body.data.lesson.quiz.questions).toBeUndefined();
  });

  it("puts the first lesson first with no previous lesson", async () => {
    const { app } = await harness();

    const response = await request(app).get("/api/lessons/lesson_es_a1_01");

    expect(response.body.data.lesson.navigation).toEqual({
      position: 1,
      total: 6,
      previous: null,
      next: { id: "lesson_es_a1_02", title: "Numbers and prices", orderNumber: 2 }
    });
  });

  it("follows the order the course page prints, across a module boundary", async () => {
    const { app } = await harness();

    const third = await request(app).get("/api/lessons/lesson_es_a1_03");
    const fourth = await request(app).get("/api/lessons/lesson_es_a1_04");

    expect(third.body.data.lesson.navigation.position).toBe(3);
    expect(third.body.data.lesson.navigation.previous).toMatchObject({ id: "lesson_es_a1_02" });
    expect(third.body.data.lesson.navigation.next).toMatchObject({ id: "lesson_es_a1_04", title: "Family and friends" });
    expect(fourth.body.data.lesson.module).toMatchObject({ id: "mod_es_a1_2", orderNumber: 2 });
    expect(fourth.body.data.lesson.navigation.previous).toMatchObject({ id: "lesson_es_a1_03" });
    expect(fourth.body.data.lesson.navigation.next).toMatchObject({ id: "lesson_es_a1_05" });
  });

  it("gives the last lesson no next lesson", async () => {
    const { app } = await harness();

    const response = await request(app).get("/api/lessons/lesson_es_a1_06");

    expect(response.body.data.lesson.navigation).toMatchObject({ position: 6, total: 6, next: null });
    expect(response.body.data.lesson.navigation.previous).toMatchObject({ id: "lesson_es_a1_05" });
  });

  it("answers 404 for a lesson that is not published, and shows it to an admin", async () => {
    const { app } = await harness();

    const anonymous = await request(app).get("/api/lessons/course_fr_a1_lesson1");
    const student = await signIn(app, STUDENT);
    const asStudent = await student.get("/api/lessons/course_fr_a1_lesson1");
    const admin = await signIn(app, ADMIN);
    const asAdmin = await admin.get("/api/lessons/course_fr_a1_lesson1");

    expect(anonymous.status).toBe(404);
    expect(anonymous.body.error).toMatchObject({ code: "not_found" });
    expect(asStudent.status).toBe(404);
    expect(asAdmin.status).toBe(200);
    expect(asAdmin.body.data.lesson).toMatchObject({ id: "course_fr_a1_lesson1", isPublished: false });
  });

  it("answers 404 for a lesson inside an unpublished course until the course is published", async () => {
    const { app, repo } = await harness();
    const course = await repo.courses.create({
      languageId: "lang_es",
      title: "Spanish at work",
      description: "A draft course about meetings and email.",
      level: "B1",
      isPublished: false
    });
    const module = await repo.modules.create({ courseId: course.id, title: "Meetings", orderNumber: 1 });
    const lesson = await repo.lessons.create({
      courseId: course.id,
      moduleId: module.id,
      title: "Opening a meeting",
      description: "Chair a short meeting in Spanish.",
      objectives: ["Open a meeting politely"],
      content: "Buenos días a todos, empezamos.",
      completionCriteria: "Read the lesson.",
      orderNumber: 1,
      isPublished: true
    });
    const student = await signIn(app, STUDENT);

    const hidden = await student.get(`/api/lessons/${lesson.id}`);
    await repo.courses.update(course.id, { isPublished: true });
    const published = await student.get(`/api/lessons/${lesson.id}`);

    expect(hidden.status).toBe(404);
    expect(published.status).toBe(200);
    expect(published.body.data.lesson.course).toMatchObject({ title: "Spanish at work", level: "B1" });
    expect(published.body.data.lesson.vocabulary).toEqual([]);
    expect(published.body.data.lesson.grammar).toEqual([]);
    expect(published.body.data.lesson.quiz).toBeNull();
    expect(published.body.data.lesson.navigation).toEqual({ position: 1, total: 1, previous: null, next: null });
  });

  it("answers 404 for a lesson that does not exist", async () => {
    const { app } = await harness();

    const response = await request(app).get("/api/lessons/lesson_nowhere");

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("not_found");
    expect(response.body.error.message).toBe("That lesson does not exist");
  });

  it("drops a lesson from a student's chain when it is unpublished, and keeps it for an admin", async () => {
    const { app, repo } = await harness();
    const extra = await repo.lessons.create({
      courseId: "course_es_a1",
      moduleId: "mod_es_a1_2",
      title: "Shopping for clothes",
      description: "Sizes, colours and trying something on.",
      objectives: ["Ask for a size"],
      content: "¿Tiene una talla más grande?",
      completionCriteria: "Read the lesson and score 70% on the quiz.",
      orderNumber: 7,
      isPublished: true
    });
    const student = await signIn(app, STUDENT);
    const before = await student.get("/api/lessons/lesson_es_a1_06");

    await repo.lessons.update(extra.id, { isPublished: false });
    const after = await student.get("/api/lessons/lesson_es_a1_06");
    const asStudent = await student.get(`/api/lessons/${extra.id}`);

    const admin = await signIn(app, ADMIN);
    const chainForAdmin = await admin.get("/api/lessons/lesson_es_a1_06");
    const draftForAdmin = await admin.get(`/api/lessons/${extra.id}`);

    expect(before.body.data.lesson.navigation.next).toMatchObject({ id: extra.id });
    expect(after.body.data.lesson.navigation.next).toBeNull();
    expect(after.body.data.lesson.navigation.total).toBe(6);
    expect(asStudent.status).toBe(404);
    expect(chainForAdmin.body.data.lesson.navigation.next).toMatchObject({ id: extra.id });
    expect(chainForAdmin.body.data.lesson.navigation.total).toBe(7);
    expect(draftForAdmin.status).toBe(200);
  });
});
