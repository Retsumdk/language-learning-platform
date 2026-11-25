import { ApiError, api } from "./api.js";

export type QuestionType = "multiple_choice" | "true_false" | "fill_blank" | "matching";

export interface QuizOption {
  id: string;
  text: string;
}

export interface QuizQuestion {
  id: string;
  questionText: string;
  questionType: QuestionType;
  points: number;
  orderNumber: number;
  options: QuizOption[];
}

export interface QuizDetail {
  id: string;
  title: string;
  passingScore: number;
  questionCount: number;
  totalPoints: number;
  lesson: { id: string; title: string };
  course: { id: string; title: string };
  questions: QuizQuestion[];
}

export interface GradedAnswer {
  questionId: string;
  correct: boolean;
  points: number;
  earned: number;
  expected: string[];
  given: string | null;
}

export interface AttemptSummary {
  id: string;
  score: number;
  passed: boolean;
  correct: number;
  total: number;
  completedAt: string;
}

export interface SubmitResult {
  quiz: { id: string; title: string; passingScore: number };
  attempt: AttemptSummary;
  attemptNumber: number;
  bestScore: number;
  result: { score: number; correct: number; total: number; passed: boolean; answers: GradedAnswer[] };
}

export interface QuizResults {
  quiz: { id: string; title: string; passingScore: number };
  attempts: AttemptSummary[];
  bestScore: number | null;
  passed: boolean;
}

/** One answer as the server expects it: the picked option, the typed text, or both. */
export interface AnswerDraft {
  answerId?: string;
  value?: string;
}

export async function fetchQuiz(quizId: string, signal?: AbortSignal): Promise<QuizDetail> {
  const data = await api<{ quiz?: QuizDetail }>(`/api/quizzes/${encodeURIComponent(quizId)}`, { signal });
  if (!data?.quiz) throw new ApiError(404, "not_found", "That quiz is not available");
  return data.quiz;
}

export async function submitQuiz(quizId: string, answers: Array<{ questionId: string } & AnswerDraft>): Promise<SubmitResult> {
  return api<SubmitResult>(`/api/quizzes/${encodeURIComponent(quizId)}/submit`, {
    method: "POST",
    body: { answers }
  });
}

export async function fetchQuizResults(quizId: string, signal?: AbortSignal): Promise<QuizResults> {
  return api<QuizResults>(`/api/quizzes/${encodeURIComponent(quizId)}/results`, { signal });
}

export function answeredCount(questions: QuizQuestion[], drafts: Record<string, AnswerDraft>): number {
  return questions.filter((question) => {
    const draft = drafts[question.id];
    if (!draft) return false;
    if (question.questionType === "fill_blank") return Boolean(draft.value && draft.value.trim().length > 0);
    return Boolean(draft.answerId);
  }).length;
}

export function formatAttemptTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}
