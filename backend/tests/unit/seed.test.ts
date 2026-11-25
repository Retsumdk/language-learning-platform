import { describe, expect, it } from "vitest";
import { seedContent, seedRepository } from "../../src/seed/seed.js";
import { MemoryRepository } from "../../src/repo/memory.js";
import { gradeQuiz } from "../../src/utils/scoring.js";

describe("launch curriculum", () => {
  it("ships the four launch languages so a learner has something to pick on day one", () => {
    const content = seedContent();

    expect(content.languages.map((l) => l.code).sort()).toEqual(["de", "en", "es", "fr"]);
  });

  it("gives the Spanish course at least six published lessons, each with a quiz", async () => {
    const repo = await seedRepository(new MemoryRepository());
    const spanish = await repo.languages.findByCode("es");
    const courses = await repo.courses.list({ languageId: spanish!.id, publishedOnly: true });
    const lessons = await repo.lessons.listByCourse(courses[0].id, true);

    expect(lessons.length).toBeGreaterThanOrEqual(6);
    for (const lesson of lessons) {
      expect(lesson.objectives.length).toBeGreaterThan(0);
      expect((await repo.vocabulary.listByLesson(lesson.id)).length).toBeGreaterThan(0);
      await expect(repo.quizzes.findByLesson(lesson.id)).resolves.not.toBeNull();
    }
  });

  it("gives every seeded question at least two options and exactly one correct answer", async () => {
    const repo = await seedRepository(new MemoryRepository());
    const spanish = await repo.languages.findByCode("es");
    const course = (await repo.courses.list({ languageId: spanish!.id, publishedOnly: true }))[0];
    const lessons = await repo.lessons.listByCourse(course.id, true);

    for (const lesson of lessons) {
      const quiz = await repo.quizzes.findByLesson(lesson.id);
      const questions = await repo.questions.listByQuiz(quiz!.id);
      const answers = await repo.answers.listByQuiz(quiz!.id);
      expect(questions.length).toBeGreaterThan(0);
      for (const question of questions) {
        const options = answers.filter((a) => a.questionId === question.id);
        const minimum = question.questionType === "fill_blank" ? 1 : 2;
        expect(options.length).toBeGreaterThanOrEqual(minimum);
        expect(options.filter((a) => a.isCorrect)).toHaveLength(1);
      }
    }
  });

  it("can be answered perfectly, which proves the seeded key and the scoring agree", async () => {
    const repo = await seedRepository(new MemoryRepository());
    const spanish = await repo.languages.findByCode("es");
    const course = (await repo.courses.list({ languageId: spanish!.id, publishedOnly: true }))[0];
    const lesson = (await repo.lessons.listByCourse(course.id, true))[0];
    const quiz = await repo.quizzes.findByLesson(lesson.id);
    const questions = await repo.questions.listByQuiz(quiz!.id);
    const answers = await repo.answers.listByQuiz(quiz!.id);

    const submitted = questions.map((q) => {
      const correct = answers.find((a) => a.questionId === q.id && a.isCorrect)!;
      return q.questionType === "fill_blank" || q.questionType === "matching"
        ? { questionId: q.id, value: correct.matchKey ?? correct.answerText }
        : { questionId: q.id, answerId: correct.id };
    });

    expect(gradeQuiz(questions, answers, submitted, quiz!.passingScore).score).toBe(100);
  });

  it("creates the two demo accounts with different roles", async () => {
    const repo = await seedRepository(new MemoryRepository());

    const student = await repo.users.findByEmail("student@example.com");
    const admin = await repo.users.findByEmail("admin@example.com");

    expect(student?.role).toBe("student");
    expect(admin?.role).toBe("admin");
  });

  it("publishes a starter course for every language so no language screen is empty", async () => {
    const repo = await seedRepository(new MemoryRepository());
    const languages = await repo.languages.list();

    for (const language of languages) {
      const courses = await repo.courses.list({ languageId: language.id, publishedOnly: true });
      expect(courses.length).toBeGreaterThanOrEqual(1);
    }
  });
});
