import type { ProgressRecord } from "../repo/types.js";

export interface ProgressSummary {
  totalLessons: number;
  completedLessons: number;
  inProgressLessons: number;
  percent: number;
}

/** Percentage of *published* lessons completed — the denominator moves when a lesson is unpublished. */
export function completionPercent(publishedLessonIds: string[], progress: ProgressRecord[]): ProgressSummary {
  const published = new Set(publishedLessonIds);
  const relevant = progress.filter((p) => published.has(p.lessonId));
  const completed = relevant.filter((p) => p.status === "completed").length;
  const inProgress = relevant.filter((p) => p.status === "in_progress").length;
  const total = published.size;
  const percent = total === 0 ? 0 : Math.round((completed / total) * 1000) / 10;
  return { totalLessons: total, completedLessons: completed, inProgressLessons: inProgress, percent };
}
