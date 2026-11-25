import { api } from "./api.js";
import type { Level } from "./catalog.js";

export interface AdminOverview {
  counts: {
    users: number;
    languages: number;
    courses: number;
    modules: number;
    lessons: number;
    vocabulary: number;
    quizzes: number;
    questions: number;
    progress: number;
    attempts: number;
  };
  activeLanguages: number;
  publishedCourses: number;
  adminCount: number;
  studentCount: number;
}

export interface AdminUserRow {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: "student" | "admin";
  disabled: boolean;
  nativeLanguageId: string | null;
  createdAt: string;
  completedLessons: number;
  attempts: number;
}

export interface AdminCourseRow {
  id: string;
  languageId: string;
  title: string;
  description: string;
  level: Level;
  isPublished: boolean;
  language: { id: string; name: string; code: string } | null;
  moduleCount: number;
  lessonCount: number;
  publishedLessons: number;
}

export interface AdminLessonSummary {
  id: string;
  title: string;
  orderNumber: number;
  isPublished: boolean;
}

export interface AdminCourseDetail {
  id: string;
  languageId: string;
  title: string;
  description: string;
  level: Level;
  isPublished: boolean;
  language: { id: string; name: string; code: string } | null;
  modules: Array<{ id: string; courseId: string; title: string; orderNumber: number; lessons: AdminLessonSummary[] }>;
}

export interface AdminVocabularyRow {
  id: string;
  lessonId: string;
  word: string;
  translation: string;
  definition: string;
  example: string;
  pronunciationUrl: string | null;
  imageUrl: string | null;
}

export interface AdminGrammarRow {
  id: string;
  lessonId: string;
  title: string;
  explanation: string;
  rules: string[];
  examples: string[];
}

export interface AdminAnswerRow {
  id: string;
  questionId: string;
  answerText: string;
  isCorrect: boolean;
  matchKey: string | null;
}

export interface AdminQuestionRow {
  id: string;
  quizId: string;
  questionText: string;
  questionType: "multiple_choice" | "true_false" | "fill_blank" | "matching";
  points: number;
  orderNumber: number;
  answers: AdminAnswerRow[];
}

export interface AdminLessonDetail {
  id: string;
  courseId: string;
  moduleId: string;
  title: string;
  description: string;
  objectives: string[];
  content: string;
  completionCriteria: string;
  orderNumber: number;
  isPublished: boolean;
  course: { id: string; title: string; level: Level } | null;
  vocabulary: AdminVocabularyRow[];
  grammar: AdminGrammarRow[];
  quiz: { id: string; lessonId: string; title: string; passingScore: number; questions: AdminQuestionRow[] } | null;
}

export interface QuestionInput {
  questionText: string;
  questionType: AdminQuestionRow["questionType"];
  points?: number;
  orderNumber?: number;
  answers: Array<{ answerText: string; isCorrect: boolean; matchKey: string | null }>;
}

export const fetchOverview = () => api<AdminOverview>("/api/admin/overview");
export const fetchUsers = () => api<{ users: AdminUserRow[] }>("/api/admin/users").then((data) => data.users);
export const updateUser = (id: string, patch: { role?: "student" | "admin"; disabled?: boolean }) =>
  api<{ user: AdminUserRow }>(`/api/admin/users/${id}`, { method: "PATCH", body: patch }).then((data) => data.user);

export const fetchCourses = () => api<{ courses: AdminCourseRow[] }>("/api/admin/courses").then((data) => data.courses);
export const fetchCourse = (id: string) => api<{ course: AdminCourseDetail }>(`/api/admin/courses/${id}`).then((data) => data.course);
export const createCourse = (input: { languageId: string; title: string; description?: string; level: Level; isPublished?: boolean }) =>
  api<{ course: AdminCourseRow }>("/api/admin/courses", { method: "POST", body: input }).then((data) => data.course);
export const updateCourse = (id: string, patch: { title?: string; description?: string; level?: Level; isPublished?: boolean }) =>
  api<{ course: AdminCourseDetail }>(`/api/admin/courses/${id}`, { method: "PATCH", body: patch }).then((data) => data.course);
export const createModule = (courseId: string, input: { title: string; orderNumber?: number }) =>
  api<{ module: { id: string; title: string } }>(`/api/admin/courses/${courseId}/modules`, { method: "POST", body: input }).then((data) => data.module);
export const updateModule = (id: string, patch: { title?: string; orderNumber?: number }) =>
  api<{ module: { id: string; title: string } }>(`/api/admin/modules/${id}`, { method: "PATCH", body: patch }).then((data) => data.module);

export const createLesson = (input: { moduleId: string; title: string; description?: string; objectives?: string[]; content?: string; isPublished?: boolean }) =>
  api<{ lesson: AdminLessonDetail }>("/api/admin/lessons", { method: "POST", body: input }).then((data) => data.lesson);
export const fetchLesson = (id: string) => api<{ lesson: AdminLessonDetail }>(`/api/admin/lessons/${id}`).then((data) => data.lesson);
export const updateLesson = (id: string, patch: { title?: string; description?: string; content?: string; objectives?: string[]; completionCriteria?: string; moduleId?: string; orderNumber?: number; isPublished?: boolean }) =>
  api<{ lesson: AdminLessonDetail }>(`/api/admin/lessons/${id}`, { method: "PATCH", body: patch }).then((data) => data.lesson);

export const addVocabulary = (lessonId: string, input: { word: string; translation: string; definition?: string; example?: string }) =>
  api<{ vocabulary: AdminVocabularyRow }>(`/api/admin/lessons/${lessonId}/vocabulary`, { method: "POST", body: input }).then((data) => data.vocabulary);
export const removeVocabulary = (id: string) => api<void>(`/api/admin/vocabulary/${id}`, { method: "DELETE" });

export const addGrammar = (lessonId: string, input: { title: string; explanation: string; rules?: string[]; examples?: string[] }) =>
  api<{ grammar: AdminGrammarRow }>(`/api/admin/lessons/${lessonId}/grammar`, { method: "POST", body: input }).then((data) => data.grammar);
export const removeGrammar = (id: string) => api<void>(`/api/admin/grammar/${id}`, { method: "DELETE" });

export const createQuiz = (lessonId: string, input: { title: string; passingScore?: number }) =>
  api<{ quiz: { id: string; title: string; passingScore: number } }>(`/api/admin/lessons/${lessonId}/quiz`, { method: "POST", body: input }).then((data) => data.quiz);
export const updateQuiz = (id: string, patch: { title?: string; passingScore?: number }) =>
  api<{ quiz: { id: string; title: string; passingScore: number } }>(`/api/admin/quizzes/${id}`, { method: "PATCH", body: patch }).then((data) => data.quiz);
export const addQuestion = (quizId: string, input: QuestionInput) =>
  api<{ question: AdminQuestionRow }>(`/api/admin/quizzes/${quizId}/questions`, { method: "POST", body: input }).then((data) => data.question);
export const updateQuestion = (id: string, input: QuestionInput) =>
  api<{ question: AdminQuestionRow }>(`/api/admin/questions/${id}`, { method: "PATCH", body: input }).then((data) => data.question);
export const removeQuestion = (id: string) => api<void>(`/api/admin/questions/${id}`, { method: "DELETE" });
