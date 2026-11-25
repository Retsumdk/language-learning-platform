import { api } from "./api.js";
import type { Level } from "./catalog.js";

export interface ProgressSummary {
  totalLessons: number;
  completedLessons: number;
  inProgressLessons: number;
  percent: number;
}

export interface CourseProgress extends ProgressSummary {
  id: string;
  title: string;
  level: Level;
  language: { id: string; name: string; code: string } | null;
  moduleCount: number;
}

export interface TrackProgress extends ProgressSummary {
  language: { id: string; name: string; code: string } | null;
  courses: number;
}

export type LessonStatus = "not_started" | "in_progress" | "completed";

export interface LessonProgress {
  id: string;
  courseId: string;
  title: string;
  orderNumber: number;
  status: LessonStatus;
  completedAt: string | null;
}

export interface AttemptHistoryItem {
  id: string;
  quizId: string;
  quizTitle: string;
  lessonId: string;
  lessonTitle: string;
  courseId: string;
  courseTitle: string;
  score: number;
  passed: boolean;
  correct: number;
  total: number;
  completedAt: string;
}

export interface ProgressOverview {
  learner: { id: string; firstName: string };
  /** Every published lesson in the catalogue. */
  summary: ProgressSummary;
  /** The same numbers for the language the learner chose — the headline the page leads with. */
  track: TrackProgress;
  courses: CourseProgress[];
  lessons: LessonProgress[];
  attempts: AttemptHistoryItem[];
}

export interface CompletionResult {
  progress: { lessonId: string; status: LessonStatus; completedAt: string | null; updated: boolean };
  course: { id: string; title: string; completedLessons: number; totalLessons: number; percent: number };
}

export async function fetchProgress(signal?: AbortSignal): Promise<ProgressOverview> {
  return api<ProgressOverview>("/api/progress", { signal });
}

export async function completeLesson(lessonId: string): Promise<CompletionResult> {
  return api<CompletionResult>("/api/progress/complete", { method: "POST", body: { lessonId } });
}

/**
 * Called when a lesson page opens, so the dashboard can list what is in progress. Best effort:
 * a visitor with no session, or a lesson that has just been withdrawn, must not break the page.
 */
export async function startLesson(lessonId: string): Promise<void> {
  try {
    await api("/api/progress/start", { method: "POST", body: { lessonId } });
  } catch {
    /* The reading itself already rendered; nothing here is worth an error message. */
  }
}

/** "12 Mar 2026" — the dashboard prints dates, never raw timestamps. */
export function formatDay(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

export interface ReviewCard {
  id: string;
  word: string;
  translation: string;
  definition: string;
  example: string;
  pronunciationUrl: string | null;
  lesson: { id: string; title: string };
  course: { id: string; title: string };
}

export interface ReviewDeck {
  /** Where the words came from: finished lessons first, then lessons under way. */
  source: "completed" | "in_progress" | "none";
  lessons: number;
  words: number;
  cards: ReviewCard[];
}

export async function fetchReviewDeck(signal?: AbortSignal): Promise<ReviewDeck> {
  return api<ReviewDeck>("/api/progress/review", { signal });
}
