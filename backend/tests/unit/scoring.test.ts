import { describe, expect, it } from "vitest";
import { gradeQuiz, type SubmittedAnswer } from "../../src/utils/scoring.js";
import type { AnswerRecord, QuestionRecord, QuestionType } from "../../src/repo/types.js";

function question(id: string, type: QuestionType, points = 1): QuestionRecord {
  return { id, quizId: "quiz_1", questionText: `Question ${id}`, questionType: type, points, orderNumber: 1 };
}

function answer(id: string, questionId: string, isCorrect: boolean, text = id, matchKey: string | null = null): AnswerRecord {
  return { id, questionId, answerText: text, isCorrect, matchKey };
}

describe("gradeQuiz", () => {
  it("scores 8 of 10 correct answers at 80 percent, which is the milestone-5 benchmark", () => {
    const questions = Array.from({ length: 10 }, (_, i) => question(`q${i}`, "multiple_choice"));
    const answers = questions.flatMap((q) => [
      answer(`${q.id}_right`, q.id, true, "right"),
      answer(`${q.id}_wrong`, q.id, false, "wrong")
    ]);
    const submitted: SubmittedAnswer[] = questions.map((q, i) => ({
      questionId: q.id,
      answerId: i < 8 ? `${q.id}_right` : `${q.id}_wrong`
    }));

    const graded = gradeQuiz(questions, answers, submitted, 70);

    expect(graded.correct).toBe(8);
    expect(graded.total).toBe(10);
    expect(graded.score).toBe(80);
    expect(graded.passed).toBe(true);
  });

  it("ignores a score the client claims and grades only the submitted answers", () => {
    const q = question("q1", "multiple_choice");
    const answers = [answer("a_right", "q1", true), answer("a_wrong", "q1", false)];
    const forged = [{ questionId: "q1", answerId: "a_wrong", score: 100 }] as unknown as SubmittedAnswer[];

    const graded = gradeQuiz([q], answers, forged, 70);

    expect(graded.score).toBe(0);
    expect(graded.correct).toBe(0);
    expect(graded.passed).toBe(false);
  });

  it("accepts an answer id that belongs to a different question as wrong rather than correct", () => {
    const q1 = question("q1", "multiple_choice");
    const q2 = question("q2", "multiple_choice");
    const answers = [answer("a1", "q1", true), answer("a2", "q2", true)];

    const graded = gradeQuiz([q1, q2], answers, [{ questionId: "q1", answerId: "a2" }], 50);

    expect(graded.answers[0].correct).toBe(false);
    expect(graded.score).toBe(0);
  });

  it("matches fill-in-the-blank values case-insensitively and ignoring extra spaces", () => {
    const q = question("q1", "fill_blank");
    const answers = [answer("a1", "q1", true, "  Buenos   Dias ")];

    const graded = gradeQuiz([q], answers, [{ questionId: "q1", value: "buenos dias" }], 70);

    expect(graded.answers[0].correct).toBe(true);
    expect(graded.score).toBe(100);
  });

  it("rejects a near-miss fill-in-the-blank answer", () => {
    const q = question("q1", "fill_blank");
    const answers = [answer("a1", "q1", true, "buenos dias")];

    const graded = gradeQuiz([q], answers, [{ questionId: "q1", value: "buenas dias" }], 70);

    expect(graded.answers[0].correct).toBe(false);
  });

  it("grades matching questions on the match key, not the visible option text", () => {
    const q = question("q1", "matching");
    const answers = [answer("a1", "q1", true, "hola", "greeting")];

    const viaKey = gradeQuiz([q], answers, [{ questionId: "q1", value: "greeting" }], 70);
    const viaText = gradeQuiz([q], answers, [{ questionId: "q1", value: "hola" }], 70);

    expect(viaKey.answers[0].correct).toBe(true);
    expect(viaText.answers[0].correct).toBe(false);
  });

  it("weights questions by their points when the quiz is not evenly weighted", () => {
    const q1 = question("q1", "multiple_choice", 2);
    const q2 = question("q2", "multiple_choice", 1);
    const answers = [answer("a1", "q1", true), answer("a2", "q2", true)];

    const graded = gradeQuiz([q1, q2], answers, [{ questionId: "q1", answerId: "a1" }], 70);

    expect(graded.score).toBe(66.7);
    expect(graded.passed).toBe(false);
  });

  it("passes a score exactly on the passing threshold and fails one point below it", () => {
    const questions = [question("q1", "true_false"), question("q2", "true_false")];
    const answers = [answer("a1", "q1", true), answer("a2", "q2", true)];
    const oneOfTwo = [{ questionId: "q1", answerId: "a1" }];

    expect(gradeQuiz(questions, answers, oneOfTwo, 50).passed).toBe(true);
    expect(gradeQuiz(questions, answers, oneOfTwo, 51).passed).toBe(false);
  });

  it("marks an unanswered question wrong and reports no given value", () => {
    const q = question("q1", "multiple_choice");
    const answers = [answer("a1", "q1", true)];

    const graded = gradeQuiz([q], answers, [], 70);

    expect(graded.answers[0]).toMatchObject({ correct: false, given: null, earned: 0 });
  });

  it("returns an empty, unpassed result for a quiz with no questions instead of dividing by zero", () => {
    const graded = gradeQuiz([], [], [], 70);

    expect(graded).toMatchObject({ score: 0, correct: 0, total: 0, passed: false });
    expect(graded.answers).toEqual([]);
  });

  it("never leaks an answer key for a question the learner answered correctly in another form", () => {
    const q = question("q1", "fill_blank");
    const answers = [answer("a1", "q1", true, "gato"), answer("a2", "q1", false, "perro")];

    const graded = gradeQuiz([q], answers, [{ questionId: "q1", value: "perro" }], 70);

    expect(graded.answers[0].expected).toEqual(["gato"]);
    expect(graded.answers[0].earned).toBe(0);
  });
});
