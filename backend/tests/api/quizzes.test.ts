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
const QUIZ = "lesson_es_a1_01_quiz";

/** Every correct pick for the seeded first quiz, expressed the way the browser sends them. */
const ALL_CORRECT = [
  { questionId: "lesson_es_a1_01_q1", answerId: "lesson_es_a1_01_q1_a1" },
  { questionId: "lesson_es_a1_01_q2", answerId: "lesson_es_a1_01_q2_a1" },
  { questionId: "lesson_es_a1_01_q3", value: "me" },
  { questionId: "lesson_es_a1_01_q4", answerId: "lesson_es_a1_01_q4_a1" }
];

describe("GET /api/quizzes/:id", () => {
  it("serves the questions with their options and never the answer key", async () => {
    const { app } = await harness();

    const response = await request(app).get(`/api/quizzes/${QUIZ}`);

    expect(response.status).toBe(200);
    const quiz = response.body.data.quiz;
    expect(quiz).toMatchObject({
      id: QUIZ,
      title: "Check your understanding",
      passingScore: 70,
      questionCount: 4,
      totalPoints: 4,
      lesson: { id: "lesson_es_a1_01", title: "Greetings and introductions" },
      course: { id: "course_es_a1", title: "Spanish for beginners" }
    });
    expect(quiz.questions.map((q: { questionType: string }) => q.questionType)).toEqual([
      "multiple_choice",
      "true_false",
      "fill_blank",
      "matching"
    ]);
    expect(quiz.questions[0]).toMatchObject({
      id: "lesson_es_a1_01_q1",
      questionText: "Which greeting is used in the morning?",
      points: 1,
      orderNumber: 1,
      options: [
        { id: "lesson_es_a1_01_q1_a1", text: "Buenos días" },
        { id: "lesson_es_a1_01_q1_a2", text: "Buenas noches" },
        { id: "lesson_es_a1_01_q1_a3", text: "Hasta luego" }
      ]
    });
    expect(quiz.questions[3].options).toEqual([
      { id: "lesson_es_a1_01_q4_a1", text: "hola" },
      { id: "lesson_es_a1_01_q4_a2", text: "adiós" }
    ]);
    // The gate: no field anywhere in the payload says which option is right.
    const serialised = JSON.stringify(quiz);
    expect(serialised).not.toContain("isCorrect");
    expect(serialised).not.toContain("is_correct");
    expect(serialised).not.toContain("matchKey");
    expect(serialised).not.toContain("expected");
  });

  it("answers 404 for an unknown quiz, an unpublished lesson and an unpublished course", async () => {
    const { app, repo } = await harness();

    expect((await request(app).get("/api/quizzes/nope")).status).toBe(404);

    await repo.lessons.update("lesson_es_a1_01", { isPublished: false });
    expect((await request(app).get(`/api/quizzes/${QUIZ}`)).status).toBe(404);
    await repo.lessons.update("lesson_es_a1_01", { isPublished: true });

    await repo.courses.update("course_es_a1", { isPublished: false });
    expect((await request(app).get(`/api/quizzes/${QUIZ}`)).status).toBe(404);
  });

  it("lets an admin preview a quiz whose lesson is still a draft", async () => {
    const { app, repo } = await harness();
    await repo.lessons.update("lesson_es_a1_01", { isPublished: false });
    const admin = await signIn(app, ADMIN);

    const response = await admin.get(`/api/quizzes/${QUIZ}`);

    expect(response.status).toBe(200);
    expect(response.body.data.quiz.questionCount).toBe(4);
  });
});

describe("POST /api/quizzes/:id/submit", () => {
  it("refuses an anonymous submission and stores nothing", async () => {
    const { app, repo } = await harness();

    const response = await request(app).post(`/api/quizzes/${QUIZ}/submit`).send({ answers: ALL_CORRECT });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("unauthenticated");
    expect((await repo.health()).counts.attempts).toBe(0);
  });

  it("marks four correct answers at 100 and stores the attempt", async () => {
    const { app, repo } = await harness();
    const student = await signIn(app, STUDENT);

    const response = await student.post(`/api/quizzes/${QUIZ}/submit`).send({ answers: ALL_CORRECT });

    expect(response.status).toBe(201);
    const data = response.body.data;
    expect(data.result).toMatchObject({ score: 100, correct: 4, total: 4, passed: true });
    expect(data.quiz).toEqual({ id: QUIZ, title: "Check your understanding", passingScore: 70 });
    expect(data.attempt).toMatchObject({ score: 100, correct: 4, total: 4, passed: true });
    expect(data.attempt.completedAt).toMatch(/Z$/);
    expect(data.attemptNumber).toBe(1);
    expect(data.bestScore).toBe(100);
    expect((await repo.health()).counts.attempts).toBe(1);
    const history = await student.get(`/api/quizzes/${QUIZ}/results`);
    expect(history.body.data.attempts).toHaveLength(1);
    expect(history.body.data.attempts[0]).toMatchObject({ score: 100, passed: true });
  });

  it("scores three of four at 75 and two of four at 50, so the pass mark is the real threshold", async () => {
    const { app } = await harness();
    const student = await signIn(app, STUDENT);

    const threeOfFour = await student
      .post(`/api/quizzes/${QUIZ}/submit`)
      .send({ answers: ALL_CORRECT.slice(0, 3) });
    expect(threeOfFour.body.data.result).toMatchObject({ score: 75, correct: 3, total: 4, passed: true });

    const twoOfFour = await student.post(`/api/quizzes/${QUIZ}/submit`).send({ answers: ALL_CORRECT.slice(0, 2) });
    expect(twoOfFour.body.data.result).toMatchObject({ score: 50, correct: 2, total: 4, passed: false });
    expect(twoOfFour.body.data.attemptNumber).toBe(2);
    expect(twoOfFour.body.data.bestScore).toBe(75);
  });

  it("ignores a score and a pass flag the client claims", async () => {
    const { app, repo } = await harness();
    const student = await signIn(app, STUDENT);

    const forged = await student.post(`/api/quizzes/${QUIZ}/submit`).send({
      score: 100,
      passed: true,
      result: { score: 100, passed: true },
      answers: [
        { questionId: "lesson_es_a1_01_q1", answerId: "lesson_es_a1_01_q1_a2", score: 100 },
        { questionId: "lesson_es_a1_01_q2", answerId: "lesson_es_a1_01_q2_a2" },
        { questionId: "lesson_es_a1_01_q3", value: "te" },
        { questionId: "lesson_es_a1_01_q4", answerId: "lesson_es_a1_01_q4_a2" }
      ]
    });

    expect(forged.status).toBe(201);
    expect(forged.body.data.result).toMatchObject({ score: 0, correct: 0, total: 4, passed: false });
    const history = await student.get(`/api/quizzes/${QUIZ}/results`);
    expect(history.body.data.attempts[0]).toMatchObject({ score: 0, passed: false });
  });

  it("treats an answer id that belongs to another question as wrong", async () => {
    const { app } = await harness();
    const student = await signIn(app, STUDENT);

    const response = await student.post(`/api/quizzes/${QUIZ}/submit`).send({
      answers: [{ questionId: "lesson_es_a1_01_q1", answerId: "lesson_es_a1_01_q2_a1" }]
    });

    expect(response.status).toBe(201);
    const graded = response.body.data.result.answers;
    expect(graded[0]).toMatchObject({ questionId: "lesson_es_a1_01_q1", correct: false, earned: 0 });
    expect(response.body.data.result.score).toBe(0);
  });

  it("accepts a typed fill-in-the-blank answer regardless of case and spacing", async () => {
    const { app } = await harness();
    const student = await signIn(app, STUDENT);

    const response = await student
      .post(`/api/quizzes/${QUIZ}/submit`)
      .send({ answers: [{ questionId: "lesson_es_a1_01_q3", value: "  ME  " }] });

    const graded = response.body.data.result.answers.find(
      (answer: { questionId: string }) => answer.questionId === "lesson_es_a1_01_q3"
    );
    expect(graded).toMatchObject({ correct: true, given: "  ME  " });
    expect(response.body.data.result.score).toBe(25);
  });

  it("grades a matching question on the match key, whether the pair is picked or typed", async () => {
    const { app } = await harness();
    const student = await signIn(app, STUDENT);

    const typed = await student
      .post(`/api/quizzes/${QUIZ}/submit`)
      .send({ answers: [{ questionId: "lesson_es_a1_01_q4", value: "hello" }] });
    const typedAnswer = typed.body.data.result.answers.find(
      (answer: { questionId: string }) => answer.questionId === "lesson_es_a1_01_q4"
    );
    expect(typedAnswer.correct).toBe(true);

    const mistyped = await student
      .post(`/api/quizzes/${QUIZ}/submit`)
      .send({ answers: [{ questionId: "lesson_es_a1_01_q4", value: "hola" }] });
    const mistypedAnswer = mistyped.body.data.result.answers.find(
      (answer: { questionId: string }) => answer.questionId === "lesson_es_a1_01_q4"
    );
    expect(mistypedAnswer.correct).toBe(false);
  });

  it("reveals the expected answers only after the submission is graded", async () => {
    const { app } = await harness();
    const student = await signIn(app, STUDENT);

    const response = await student
      .post(`/api/quizzes/${QUIZ}/submit`)
      .send({ answers: [{ questionId: "lesson_es_a1_01_q1", answerId: "lesson_es_a1_01_q1_a2" }] });

    const first = response.body.data.result.answers[0];
    expect(first).toMatchObject({ correct: false, expected: ["Buenos días"], given: "lesson_es_a1_01_q1_a2" });
  });

  it("rejects a body that answers the same question twice", async () => {
    const { app } = await harness();
    const student = await signIn(app, STUDENT);

    const response = await student.post(`/api/quizzes/${QUIZ}/submit`).send({
      answers: [
        { questionId: "lesson_es_a1_01_q1", answerId: "lesson_es_a1_01_q1_a1" },
        { questionId: "lesson_es_a1_01_q1", answerId: "lesson_es_a1_01_q1_a2" }
      ]
    });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("validation_failed");
  });

  it("marks an unanswered question wrong rather than rejecting the submission", async () => {
    const { app } = await harness();
    const student = await signIn(app, STUDENT);

    const response = await student.post(`/api/quizzes/${QUIZ}/submit`).send({ answers: [] });

    expect(response.status).toBe(201);
    expect(response.body.data.result).toMatchObject({ score: 0, correct: 0, total: 4, passed: false });
    expect(response.body.data.result.answers.every((answer: { correct: boolean }) => answer.correct === false)).toBe(true);
  });

  it("refuses a submission to a quiz the learner cannot see", async () => {
    const { app, repo } = await harness();
    await repo.lessons.update("lesson_es_a1_01", { isPublished: false });
    const student = await signIn(app, STUDENT);

    const response = await student.post(`/api/quizzes/${QUIZ}/submit`).send({ answers: ALL_CORRECT });

    expect(response.status).toBe(404);
    expect((await repo.health()).counts.attempts).toBe(0);
  });
});

describe("GET /api/quizzes/:id/results", () => {
  it("requires a session and answers 404 for an unknown quiz", async () => {
    const { app } = await harness();

    expect((await request(app).get(`/api/quizzes/${QUIZ}/results`)).status).toBe(401);

    const student = await signIn(app, STUDENT);
    expect((await student.get("/api/quizzes/nope/results")).status).toBe(404);
  });

  it("returns this learner's attempts newest first with their best score", async () => {
    const { app } = await harness();
    const student = await signIn(app, STUDENT);
    await student.post(`/api/quizzes/${QUIZ}/submit`).send({ answers: ALL_CORRECT.slice(0, 2) });
    await student.post(`/api/quizzes/${QUIZ}/submit`).send({ answers: ALL_CORRECT });

    const response = await student.get(`/api/quizzes/${QUIZ}/results`);

    expect(response.status).toBe(200);
    const data = response.body.data;
    expect(data.quiz).toEqual({ id: QUIZ, title: "Check your understanding", passingScore: 70 });
    expect(data.attempts).toHaveLength(2);
    expect(data.attempts[0]).toMatchObject({ score: 100, correct: 4, total: 4, passed: true });
    expect(data.attempts[1]).toMatchObject({ score: 50, correct: 2, total: 4, passed: false });
    expect(data.bestScore).toBe(100);
    expect(data.passed).toBe(true);
  });

  it("keeps one learner's attempts out of another learner's history", async () => {
    const { app } = await harness();
    const student = await signIn(app, STUDENT);
    await student.post(`/api/quizzes/${QUIZ}/submit`).send({ answers: ALL_CORRECT });

    const admin = await signIn(app, ADMIN);
    const response = await admin.get(`/api/quizzes/${QUIZ}/results`);

    expect(response.status).toBe(200);
    expect(response.body.data.attempts).toEqual([]);
    expect(response.body.data.bestScore).toBeNull();
    expect(response.body.data.passed).toBe(false);
  });
});
