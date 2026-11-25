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

describe("GET /api/languages", () => {
  it("lists the four launch languages to a visitor with no session", async () => {
    const { app } = await harness();

    const response = await request(app).get("/api/languages");

    expect(response.status).toBe(200);
    expect(response.body.data.languages.map((l: { code: string }) => l.code)).toEqual(["es", "fr", "en", "de"]);
    expect(response.body.data.languages[0]).toMatchObject({ id: "lang_es", name: "Spanish" });
  });

  it("hides a language an admin has switched off", async () => {
    const { app, repo } = await harness();
    await repo.languages.create({ name: "Italian", code: "it", isActive: false });

    const response = await request(app).get("/api/languages");

    expect(response.status).toBe(200);
    expect(response.body.data.languages.map((l: { code: string }) => l.code)).not.toContain("it");
  });
});

describe("POST /api/users/languages", () => {
  it("refuses to save a preference without a session", async () => {
    const { app } = await harness();

    const response = await request(app)
      .post("/api/users/languages")
      .send({ languageId: "es", proficiencyLevel: "A1", learningGoal: "Travel" });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("unauthenticated");
  });

  it("saves the onboarding choice by language code and echoes the language name", async () => {
    const { app } = await harness();
    const agent = await signIn(app, STUDENT);

    const response = await agent
      .post("/api/users/languages")
      .send({ languageId: "es", proficiencyLevel: "A1", learningGoal: "travel" });

    expect(response.status).toBe(201);
    expect(response.body.data.preference).toMatchObject({
      languageId: "lang_es",
      proficiencyLevel: "A1",
      learningGoal: "Travel",
      language: { name: "Spanish", code: "es" }
    });
  });

  it("updates the level and goal on a second save instead of adding a duplicate", async () => {
    const { app } = await harness();
    const agent = await signIn(app, STUDENT);
    await agent.post("/api/users/languages").send({ languageId: "es", proficiencyLevel: "A1", learningGoal: "Travel" });

    const second = await agent
      .post("/api/users/languages")
      .send({ languageId: "lang_es", proficiencyLevel: "B2", learningGoal: "Work" });
    const list = await agent.get("/api/users/languages");

    expect(second.status).toBe(200);
    expect(second.body.data.preference).toMatchObject({ proficiencyLevel: "B2", learningGoal: "Work" });
    expect(list.body.data.preferences).toHaveLength(1);
  });

  it("accepts a second language alongside the first", async () => {
    const { app } = await harness();
    const agent = await signIn(app, STUDENT);
    await agent.post("/api/users/languages").send({ languageId: "es", proficiencyLevel: "A1", learningGoal: "Travel" });
    await agent.post("/api/users/languages").send({ languageId: "fr", proficiencyLevel: "A2", learningGoal: "Culture" });

    const list = await agent.get("/api/users/languages");

    expect(list.status).toBe(200);
    expect(list.body.data.preferences.map((p: { languageId: string }) => p.languageId).sort()).toEqual([
      "lang_es",
      "lang_fr"
    ]);
  });

  it("makes the language just saved the primary one and keeps the other alongside it", async () => {
    const { app } = await harness();
    const agent = await signIn(app, STUDENT);
    await agent.post("/api/users/languages").send({ languageId: "es", proficiencyLevel: "A1", learningGoal: "Travel" });

    const second = await agent
      .post("/api/users/languages")
      .send({ languageId: "de", proficiencyLevel: "B1", learningGoal: "Work" });
    const list = await agent.get("/api/users/languages");

    expect(second.body.data.preference).toMatchObject({ languageId: "lang_de", isPrimary: true });
    const rows = list.body.data.preferences as Array<{ languageId: string; isPrimary: boolean }>;
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ languageId: "lang_de", isPrimary: true });
    expect(rows.find((row) => row.languageId === "lang_es")?.isPrimary).toBe(false);
  });

  it("moves the primary flag back when the learner changes their mind", async () => {
    const { app } = await harness();
    const agent = await signIn(app, STUDENT);
    await agent.post("/api/users/languages").send({ languageId: "es", proficiencyLevel: "A1", learningGoal: "Travel" });
    await agent.post("/api/users/languages").send({ languageId: "fr", proficiencyLevel: "A2", learningGoal: "Culture" });

    await agent.post("/api/users/languages").send({ languageId: "es", proficiencyLevel: "B1", learningGoal: "Work" });
    const list = await agent.get("/api/users/languages");

    const rows = list.body.data.preferences as Array<{ languageId: string; isPrimary: boolean }>;
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ languageId: "lang_es", isPrimary: true, proficiencyLevel: "B1" });
    expect(rows.filter((row) => row.isPrimary)).toHaveLength(1);
  });

  it("rejects an unknown language with 404", async () => {
    const { app } = await harness();
    const agent = await signIn(app, STUDENT);

    const response = await agent
      .post("/api/users/languages")
      .send({ languageId: "klingon", proficiencyLevel: "A1", learningGoal: "Travel" });

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("not_found");
  });

  it("rejects a switched-off language with 400 on the languageId field", async () => {
    const { app, repo } = await harness();
    await repo.languages.create({ name: "Italian", code: "it", isActive: false });
    const agent = await signIn(app, STUDENT);

    const response = await agent
      .post("/api/users/languages")
      .send({ languageId: "it", proficiencyLevel: "A1", learningGoal: "Travel" });

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual([{ field: "languageId", message: "Choose an active language" }]);
  });

  it("rejects a level outside A1-B2 and a goal outside the fixed list", async () => {
    const { app } = await harness();
    const agent = await signIn(app, STUDENT);

    const badLevel = await agent
      .post("/api/users/languages")
      .send({ languageId: "es", proficiencyLevel: "C1", learningGoal: "Travel" });
    const badGoal = await agent
      .post("/api/users/languages")
      .send({ languageId: "es", proficiencyLevel: "A1", learningGoal: "Retirement" });

    expect(badLevel.status).toBe(400);
    expect(badLevel.body.error.details[0].field).toBe("proficiencyLevel");
    expect(badGoal.status).toBe(400);
    expect(badGoal.body.error.details[0].field).toBe("learningGoal");
  });
});

describe("GET /api/courses", () => {
  it("shows a visitor every published course with a language and lesson count", async () => {
    const { app } = await harness();

    const response = await request(app).get("/api/courses");

    expect(response.status).toBe(200);
    expect(response.body.data.courses).toHaveLength(4);
    const spanish = response.body.data.courses.find((c: { id: string }) => c.id === "course_es_a1");
    expect(spanish).toMatchObject({
      title: "Spanish for beginners",
      level: "A1",
      language: { name: "Spanish", code: "es" },
      moduleCount: 2,
      lessonCount: 6
    });
  });

  it("lets a learner filter to their language and level and see only the matching published course", async () => {
    const { app } = await harness();
    const agent = await signIn(app, STUDENT);

    const response = await agent.get("/api/courses?language=es&level=A1");

    expect(response.status).toBe(200);
    expect(response.body.data.courses.map((c: { id: string }) => c.id)).toEqual(["course_es_a1"]);
    expect(response.body.data.filters).toEqual({ language: { id: "lang_es", name: "Spanish", code: "es" }, level: "A1" });
  });

  it("returns an empty list, not an error, when nothing matches the filter", async () => {
    const { app } = await harness();

    const response = await request(app).get("/api/courses?language=es&level=B1");

    expect(response.status).toBe(200);
    expect(response.body.data.courses).toEqual([]);
  });

  it("rejects a level that is not on the scale", async () => {
    const { app } = await harness();

    const response = await request(app).get("/api/courses?level=Z9");

    expect(response.status).toBe(400);
    expect(response.body.error.details[0].field).toBe("level");
  });

  it("answers 404 for a language that does not exist", async () => {
    const { app } = await harness();

    const response = await request(app).get("/api/courses?language=klingon");

    expect(response.status).toBe(404);
  });

  it("hides an unpublished course from a student but shows it to an admin", async () => {
    const { app, repo } = await harness();
    await repo.courses.update("course_es_a1", { isPublished: false });
    const student = await signIn(app, STUDENT);
    const admin = await signIn(app, ADMIN);

    const studentList = await student.get("/api/courses");
    const adminList = await admin.get("/api/courses");

    expect(studentList.body.data.courses.map((c: { id: string }) => c.id)).not.toContain("course_es_a1");
    expect(adminList.body.data.courses.map((c: { id: string }) => c.id)).toContain("course_es_a1");
  });
});

describe("GET /api/courses/:id", () => {
  it("returns the modules in order with their published lessons", async () => {
    const { app } = await harness();

    const response = await request(app).get("/api/courses/course_es_a1");

    expect(response.status).toBe(200);
    const course = response.body.data.course;
    expect(course.modules.map((m: { title: string }) => m.title)).toEqual(["First contact", "Everyday situations"]);
    expect(course.modules[0].lessons.map((l: { id: string }) => l.id)).toEqual([
      "lesson_es_a1_01",
      "lesson_es_a1_02",
      "lesson_es_a1_03"
    ]);
    expect(course.modules[0].lessons[0]).toMatchObject({
      title: "Greetings and introductions",
      orderNumber: 1
    });
    expect(course.modules[0].lessons[0].objectives.length).toBeGreaterThan(0);
    expect(course.lessonCount).toBe(6);
  });

  it("drops an unpublished lesson from a student's view and keeps it for an admin", async () => {
    const { app, repo } = await harness();
    await repo.lessons.update("lesson_es_a1_02", { isPublished: false });
    const student = await signIn(app, STUDENT);
    const admin = await signIn(app, ADMIN);

    const studentView = await student.get("/api/courses/course_es_a1");
    const adminView = await admin.get("/api/courses/course_es_a1");

    expect(studentView.body.data.course.lessonCount).toBe(5);
    expect(JSON.stringify(studentView.body)).not.toContain("lesson_es_a1_02");
    expect(adminView.body.data.course.lessonCount).toBe(6);
  });

  it("answers 404 for a course that does not exist", async () => {
    const { app } = await harness();

    const response = await request(app).get("/api/courses/course_nope");

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("not_found");
  });

  it("answers 404 for an unpublished course to a student and 200 to an admin", async () => {
    const { app, repo } = await harness();
    await repo.courses.update("course_fr_a1", { isPublished: false });
    const student = await signIn(app, STUDENT);
    const admin = await signIn(app, ADMIN);

    const studentView = await student.get("/api/courses/course_fr_a1");
    const adminView = await admin.get("/api/courses/course_fr_a1");

    expect(studentView.status).toBe(404);
    expect(adminView.status).toBe(200);
  });

  it("hides the unpublished starter lesson that a stub course contains", async () => {
    const { app } = await harness();

    const response = await request(app).get("/api/courses/course_fr_a1");

    expect(response.status).toBe(200);
    expect(response.body.data.course.modules).toEqual([]);
    expect(response.body.data.course.lessonCount).toBe(0);
  });
});
