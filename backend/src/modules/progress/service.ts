import type {
  AttemptRecord,
  CourseRecord,
  Language,
  LessonRecord,
  ProgressRecord,
  QuizRecord,
  Repository,
  UserRecord
} from "../../repo/types.js";
import { AppError } from "../../utils/errors.js";
import { completionPercent, type ProgressSummary } from "../../utils/progress.js";

export interface CourseProgress extends ProgressSummary {
  id: string;
  title: string;
  level: CourseRecord["level"];
  language: { id: string; name: string; code: string } | null;
  moduleCount: number;
}

export interface TrackProgress extends ProgressSummary {
  /** The learner's primary language, or null when they have not chosen one yet. */
  language: { id: string; name: string; code: string } | null;
  courses: number;
}

export interface LessonProgress {
  id: string;
  courseId: string;
  title: string;
  orderNumber: number;
  status: ProgressRecord["status"];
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
  /** Every published lesson in the catalogue — the honest denominator for the whole dashboard. */
  summary: ProgressSummary;
  /** The same numbers for the language the learner chose, which is the headline the product leads with. */
  track: TrackProgress;
  courses: CourseProgress[];
  lessons: LessonProgress[];
  attempts: AttemptHistoryItem[];
}

export interface CompletionResult {
  progress: { lessonId: string; status: ProgressRecord["status"]; completedAt: string | null; updated: boolean };
  course: { id: string; title: string; completedLessons: number; totalLessons: number; percent: number };
}

export interface StartResult {
  progress: { lessonId: string; status: ProgressRecord["status"]; completedAt: string | null };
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
  /** Finished lessons first; lessons merely started are the fallback, so the deck is never empty by accident. */
  source: "completed" | "in_progress" | "none";
  lessons: number;
  words: number;
  cards: ReviewCard[];
}

const ATTEMPT_HISTORY_LIMIT = 10;
const REVIEW_WORD_LIMIT = 60;
const LEVEL_ORDER: Record<CourseRecord["level"], number> = { A1: 1, A2: 2, B1: 3, B2: 4 };

/** Students only ever see published content; admins see everything, which is how the dashboard previews drafts. */
const publishedOnlyFor = (viewer: UserRecord): boolean => viewer.role !== "admin";

const languageRef = (language: Language | undefined): { id: string; name: string; code: string } | null =>
  language ? { id: language.id, name: language.name, code: language.code } : null;

/** The stored graded answers, so history can say "3 of 4" without trusting the stored score. */
const markedCounts = (row: AttemptRecord): { correct: number; total: number } => {
  try {
    const graded = JSON.parse(row.answersJson) as Array<{ correct?: boolean }>;
    if (!Array.isArray(graded)) return { correct: 0, total: 0 };
    return { correct: graded.filter((answer) => answer?.correct === true).length, total: graded.length };
  } catch {
    return { correct: 0, total: 0 };
  }
};

export function createProgressService({
  repo,
  now = () => new Date().toISOString()
}: {
  repo: Repository;
  now?: () => string;
}) {
  /** 404, not 403, for a draft: a learner should not be able to confirm unpublished content exists. */
  async function loadVisibleLesson(lessonId: string, viewer: UserRecord): Promise<{ lesson: LessonRecord; course: CourseRecord }> {
    const lesson = await repo.lessons.findById(lessonId);
    if (!lesson) throw AppError.notFound("That lesson does not exist");
    const course = await repo.courses.findById(lesson.courseId);
    if (!course) throw AppError.notFound("That lesson does not exist");
    if (publishedOnlyFor(viewer) && (!lesson.isPublished || !course.isPublished)) {
      throw AppError.notFound("That lesson does not exist");
    }
    return { lesson, course };
  }

  async function courseStats(
    course: CourseRecord,
    viewer: UserRecord,
    progress: ProgressRecord[]
  ): Promise<Omit<CourseProgress, "language" | "moduleCount">> {
    const lessons = await repo.lessons.listByCourse(course.id, publishedOnlyFor(viewer));
    const summary = completionPercent(
      lessons.map((lesson) => lesson.id),
      progress
    );
    return { id: course.id, title: course.title, level: course.level, ...summary };
  }

  return {
    async overview(user: UserRecord): Promise<ProgressOverview> {
      const [courses, languages, progress, preferences] = await Promise.all([
        repo.courses.list({ publishedOnly: true }),
        repo.languages.listAll(),
        repo.progress.listForUser(user.id),
        repo.userLanguages.listForUser(user.id)
      ]);

      const languageIndex = new Map(languages.map((language) => [language.id, language]));
      const lessonsByCourse = new Map<string, LessonRecord[]>();
      for (const course of courses) {
        lessonsByCourse.set(course.id, await repo.lessons.listByCourse(course.id, true));
      }
      const moduleCounts = new Map<string, number>();
      for (const course of courses) {
        moduleCounts.set(course.id, (await repo.modules.listByCourse(course.id)).length);
      }

      const primary = preferences.find((row) => row.isPrimary) ?? preferences[0] ?? null;
      const sorted = courses.slice().sort((a, b) => {
        const aPrimary = Number(a.languageId === primary?.languageId);
        const bPrimary = Number(b.languageId === primary?.languageId);
        if (aPrimary !== bPrimary) return bPrimary - aPrimary;
        if (a.level !== b.level) return LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level];
        return a.title.localeCompare(b.title);
      });

      const courseProgress: CourseProgress[] = sorted.map((course) => {
        const lessons = lessonsByCourse.get(course.id) ?? [];
        return {
          id: course.id,
          title: course.title,
          level: course.level,
          language: languageRef(languageIndex.get(course.languageId)),
          moduleCount: moduleCounts.get(course.id) ?? 0,
          ...completionPercent(
            lessons.map((lesson) => lesson.id),
            progress
          )
        };
      });

      const allPublished = [...lessonsByCourse.values()].flat().map((lesson) => lesson.id);
      const summary = completionPercent(allPublished, progress);

      const trackCourses = primary ? courseProgress.filter((course) => course.language?.id === primary.languageId) : courseProgress;
      const trackIds = trackCourses.flatMap((course) => (lessonsByCourse.get(course.id) ?? []).map((lesson) => lesson.id));
      const track: TrackProgress = {
        language: primary ? languageRef(languageIndex.get(primary.languageId)) : null,
        courses: trackCourses.length,
        ...completionPercent(trackIds, progress)
      };

      const statusByLesson = new Map(progress.map((row) => [row.lessonId, row]));
      const lessons: LessonProgress[] = sorted.flatMap((course) =>
        (lessonsByCourse.get(course.id) ?? [])
          .slice()
          .sort((a, b) => a.orderNumber - b.orderNumber)
          .map((lesson) => {
            const row = statusByLesson.get(lesson.id);
            return {
              id: lesson.id,
              courseId: course.id,
              title: lesson.title,
              orderNumber: lesson.orderNumber,
              status: row?.status ?? "not_started",
              completedAt: row?.completedAt ?? null
            };
          })
      );

      // History links back to the quiz, so an attempt on content that has since been withdrawn is
      // left out rather than rendered as a dead link. The learner's own attempts are never re-scored.
      const attempts: AttemptHistoryItem[] = [];
      const quizCache = new Map<string, QuizRecord | null>();
      const lessonCache = new Map<string, LessonRecord | null>();
      const courseCache = new Map<string, CourseRecord | null>();
      const newestFirst = await repo.attempts.listForUser(user.id);
      newestFirst.sort((a, b) => b.completedAt.localeCompare(a.completedAt));
      for (const attempt of newestFirst) {
        if (attempts.length >= ATTEMPT_HISTORY_LIMIT) break;
        if (!quizCache.has(attempt.quizId)) quizCache.set(attempt.quizId, await repo.quizzes.findById(attempt.quizId));
        const quiz = quizCache.get(attempt.quizId) ?? null;
        if (!quiz) continue;
        if (!lessonCache.has(quiz.lessonId)) lessonCache.set(quiz.lessonId, await repo.lessons.findById(quiz.lessonId));
        const lesson = lessonCache.get(quiz.lessonId) ?? null;
        if (!lesson || !lesson.isPublished) continue;
        if (!courseCache.has(lesson.courseId)) courseCache.set(lesson.courseId, await repo.courses.findById(lesson.courseId));
        const course = courseCache.get(lesson.courseId) ?? null;
        if (!course || !course.isPublished) continue;
        attempts.push({
          id: attempt.id,
          quizId: quiz.id,
          quizTitle: quiz.title,
          lessonId: lesson.id,
          lessonTitle: lesson.title,
          courseId: course.id,
          courseTitle: course.title,
          score: attempt.score,
          passed: attempt.passed,
          ...markedCounts(attempt),
          completedAt: attempt.completedAt
        });
      }

      return { learner: { id: user.id, firstName: user.firstName }, summary, track, courses: courseProgress, lessons, attempts };
    },

    /**
     * The review deck: words from lessons this learner has finished, falling back to lessons under
     * way so a learner who has just started still has something to practise. Only published content.
     */
    async reviewDeck(user: UserRecord): Promise<ReviewDeck> {
      const progress = await repo.progress.listForUser(user.id);
      const statusOf = new Map(progress.map((row) => [row.lessonId, row.status]));
      const courses = await repo.courses.list({ publishedOnly: true });

      const visible: Array<{ course: CourseRecord; lesson: LessonRecord }> = [];
      for (const course of courses) {
        for (const lesson of await repo.lessons.listByCourse(course.id, true)) visible.push({ course, lesson });
      }

      const finished = visible.filter(({ lesson }) => statusOf.get(lesson.id) === "completed");
      const underWay = visible.filter(({ lesson }) => statusOf.get(lesson.id) === "in_progress");
      const chosen = finished.length > 0 ? finished : underWay;
      const source: ReviewDeck["source"] = finished.length > 0 ? "completed" : underWay.length > 0 ? "in_progress" : "none";

      const cards: ReviewCard[] = [];
      for (const { course, lesson } of chosen) {
        if (cards.length >= REVIEW_WORD_LIMIT) break;
        for (const word of await repo.vocabulary.listByLesson(lesson.id)) {
          if (cards.length >= REVIEW_WORD_LIMIT) break;
          cards.push({
            id: word.id,
            word: word.word,
            translation: word.translation,
            definition: word.definition,
            example: word.example,
            pronunciationUrl: word.pronunciationUrl,
            lesson: { id: lesson.id, title: lesson.title },
            course: { id: course.id, title: course.title }
          });
        }
      }

      return { source, lessons: chosen.length, words: cards.length, cards };
    },

    async completeLesson(lessonId: string, user: UserRecord): Promise<CompletionResult> {
      const { course } = await loadVisibleLesson(lessonId, user);
      const before = (await repo.progress.listForUser(user.id)).find((row) => row.lessonId === lessonId);
      // First completion wins: a second call keeps the original completed_at and changes nothing.
      const row = await repo.progress.complete(user.id, lessonId, now());
      const stats = await courseStats(course, user, await repo.progress.listForUser(user.id));
      return {
        progress: { lessonId: row.lessonId, status: row.status, completedAt: row.completedAt, updated: before?.status !== "completed" },
        course: {
          id: course.id,
          title: course.title,
          completedLessons: stats.completedLessons,
          totalLessons: stats.totalLessons,
          percent: stats.percent
        }
      };
    },

    async startLesson(lessonId: string, user: UserRecord): Promise<StartResult> {
      await loadVisibleLesson(lessonId, user);
      const row = await repo.progress.start(user.id, lessonId);
      return { progress: { lessonId: row.lessonId, status: row.status, completedAt: row.completedAt } };
    }
  };
}

export type ProgressService = ReturnType<typeof createProgressService>;
