import { ApiError, api } from "./api.js";

export interface Language {
  id: string;
  name: string;
  code: string;
  isActive: boolean;
}

export const LEVELS = ["A1", "A2", "B1", "B2"] as const;
export type Level = (typeof LEVELS)[number];

export const LEARNING_GOALS = ["Travel", "Work", "Study", "Conversation", "Culture"] as const;
export type LearningGoal = (typeof LEARNING_GOALS)[number];

export const LEVEL_HINTS: Record<Level, string> = {
  A1: "I am starting from the beginning.",
  A2: "I know the basics and simple phrases.",
  B1: "I can hold a conversation on familiar topics.",
  B2: "I can discuss most topics with confidence."
};

export const GOAL_HINTS: Record<LearningGoal, string> = {
  Travel: "Getting around, ordering, asking for help.",
  Work: "Meetings, email and professional vocabulary.",
  Study: "Reading, exams and academic language.",
  Conversation: "Everyday speaking with friends and family.",
  Culture: "Books, films and the life behind the language."
};

export interface CourseSummary {
  id: string;
  title: string;
  description: string;
  level: Level;
  languageId: string;
  language: { id: string; name: string; code: string } | null;
  moduleCount: number;
  lessonCount: number;
}

export type ProgressStatus = "not_started" | "in_progress" | "completed";

export interface LessonSummary {
  id: string;
  title: string;
  description: string;
  objectives: string[];
  orderNumber: number;
  /** The signed-in learner's own progress; a visitor always reads `not_started`. */
  status: ProgressStatus;
  completed: boolean;
}

export interface ModuleSummary {
  id: string;
  title: string;
  orderNumber: number;
  lessons: LessonSummary[];
}

export interface CourseDetail extends CourseSummary {
  modules: ModuleSummary[];
  /** Null for a visitor: there is no learner, so there is no percentage to print. */
  progress: { totalLessons: number; completedLessons: number; inProgressLessons: number; percent: number } | null;
}

export interface Preference {
  id: string;
  languageId: string;
  language: { id: string; name: string; code: string } | null;
  proficiencyLevel: Level;
  learningGoal: LearningGoal;
  /** The language the learner chose last; the API sorts it first. */
  isPrimary: boolean;
}

export async function fetchLanguages(): Promise<Language[]> {
  const data = await api<{ languages: Language[] }>("/api/languages");
  return data.languages;
}

export async function fetchCourses(
  filters: { language?: string; level?: string },
  signal?: AbortSignal
): Promise<{ courses: CourseSummary[]; filters: { language: { id: string; name: string; code: string } | null; level: Level | null } }> {
  const query = new URLSearchParams();
  if (filters.language) query.set("language", filters.language);
  if (filters.level) query.set("level", filters.level);
  const suffix = query.toString() ? `?${query.toString()}` : "";
  const data = await api<{ courses?: CourseSummary[]; filters?: { language: { id: string; name: string; code: string } | null; level: Level | null } }>(
    `/api/courses${suffix}`,
    { signal }
  );
  if (!data?.courses) throw new ApiError(500, "unexpected_response", "The course list came back empty. Please try again.");
  return { courses: data.courses, filters: data.filters ?? { language: null, level: null } };
}

export async function fetchCourse(courseId: string, signal?: AbortSignal): Promise<CourseDetail> {
  const data = await api<{ course?: CourseDetail }>(`/api/courses/${encodeURIComponent(courseId)}`, { signal });
  // A URL with no id would otherwise match the list endpoint and hand back a course-shaped nothing.
  if (!data?.course) throw new ApiError(404, "not_found", "That course is not available");
  return data.course;
}

export async function fetchPreferences(signal?: AbortSignal): Promise<Preference[]> {
  const data = await api<{ preferences: Preference[] }>("/api/users/languages", { signal });
  return data.preferences;
}

export async function savePreference(input: {
  languageId: string;
  proficiencyLevel: Level;
  learningGoal: LearningGoal;
}): Promise<Preference> {
  const data = await api<{ preference: Preference }>("/api/users/languages", { method: "POST", body: input });
  return data.preference;
}
