import type { AnswerRecord, QuestionRecord } from "../repo/types.js";

export interface SubmittedAnswer {
  questionId: string;
  answerId?: string | null;
  value?: string | null;
}

export interface GradedAnswer {
  questionId: string;
  correct: boolean;
  points: number;
  earned: number;
  expected: string[];
  given: string | null;
}

export interface GradedQuiz {
  score: number;
  correct: number;
  total: number;
  passed: boolean;
  answers: GradedAnswer[];
}

const normalise = (value: string): string => value.trim().toLowerCase().replace(/\s+/g, " ");

function expectedFor(question: QuestionRecord, answers: AnswerRecord[]): string[] {
  const forQuestion = answers.filter((a) => a.questionId === question.id && a.isCorrect);
  return forQuestion.map((a) => (question.questionType === "matching" ? a.matchKey ?? a.answerText : a.answerText));
}

/**
 * Scores a submission server-side. The client's claimed score is never read:
 * only question ids and the picked/typed values are trusted (spec §14.1).
 */
export function gradeQuiz(
  questions: QuestionRecord[],
  answers: AnswerRecord[],
  submitted: SubmittedAnswer[],
  passingScore: number
): GradedQuiz {
  if (questions.length === 0) {
    return { score: 0, correct: 0, total: 0, passed: false, answers: [] };
  }
  const byQuestion = new Map<string, SubmittedAnswer>();
  for (const s of submitted) {
    if (!byQuestion.has(s.questionId)) byQuestion.set(s.questionId, s);
  }

  const graded: GradedAnswer[] = [];
  let earned = 0;
  let possible = 0;
  let correctCount = 0;

  for (const question of questions) {
    const expected = expectedFor(question, answers);
    const given = byQuestion.get(question.id);
    possible += question.points;

    let correct = false;
    if (given) {
      if (question.questionType === "fill_blank") {
        correct = expected.some((e) => normalise(e) === normalise(given.value ?? ""));
      } else if (question.questionType === "matching") {
        // A matching pair may be picked like an option or typed as the match key; both are graded on the key.
        const picked = given.answerId ? answers.find((a) => a.id === given.answerId) : null;
        if (picked) correct = picked.questionId === question.id && picked.isCorrect;
        else correct = expected.some((e) => normalise(e) === normalise(given.value ?? ""));
      } else {
        const picked = given.answerId ? answers.find((a) => a.id === given.answerId) : null;
        correct = Boolean(picked && picked.questionId === question.id && picked.isCorrect);
      }
    }
    if (correct) {
      earned += question.points;
      correctCount += 1;
    }
    graded.push({
      questionId: question.id,
      correct,
      points: question.points,
      earned: correct ? question.points : 0,
      expected,
      given: given?.value ?? given?.answerId ?? null
    });
  }

  const score = possible === 0 ? 0 : Math.round((earned / possible) * 1000) / 10;
  return {
    score,
    correct: correctCount,
    total: questions.length,
    passed: score >= passingScore,
    answers: graded
  };
}
