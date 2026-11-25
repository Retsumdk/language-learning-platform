import { ApiError, api } from "./api.js";
import type { Level } from "./catalog.js";

export interface VocabularyItem {
  id: string;
  word: string;
  translation: string;
  definition: string;
  example: string;
  pronunciationUrl: string | null;
  imageUrl: string | null;
}

export interface GrammarTopic {
  id: string;
  title: string;
  explanation: string;
  rules: string[];
  examples: string[];
}

export interface NeighbourLesson {
  id: string;
  title: string;
  orderNumber: number;
}

export interface LessonQuizSummary {
  id: string;
  title: string;
  passingScore: number;
  questionCount: number;
}

export interface LessonDetail {
  id: string;
  title: string;
  description: string;
  content: string;
  objectives: string[];
  completionCriteria: string;
  orderNumber: number;
  isPublished: boolean;
  course: { id: string; title: string; level: Level; language: { id: string; name: string; code: string } | null };
  module: { id: string; title: string; orderNumber: number } | null;
  vocabulary: VocabularyItem[];
  grammar: GrammarTopic[];
  quiz: LessonQuizSummary | null;
  /** The signed-in learner's own record; null for a visitor. */
  progress: { status: "not_started" | "in_progress" | "completed"; completedAt: string | null } | null;
  navigation: { position: number; total: number; previous: NeighbourLesson | null; next: NeighbourLesson | null };
}

export async function fetchLesson(lessonId: string, signal?: AbortSignal): Promise<LessonDetail> {
  const data = await api<{ lesson?: LessonDetail }>(`/api/lessons/${encodeURIComponent(lessonId)}`, { signal });
  // A URL with a missing id would otherwise come back as a lesson-shaped nothing and render blank.
  if (!data?.lesson) throw new ApiError(404, "not_found", "That lesson is not available");
  return data.lesson;
}
