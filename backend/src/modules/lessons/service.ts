import type { CourseRecord, Language, LessonRecord, Level, ModuleRecord, ProgressStatus, Repository, UserRecord } from "../../repo/types.js";
import { AppError } from "../../utils/errors.js";

export interface NeighbourLesson {
  id: string;
  title: string;
  orderNumber: number;
}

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
  /** The signed-in learner's own record for this lesson. Null for a visitor. */
  progress: { status: ProgressStatus; completedAt: string | null } | null;
  navigation: { position: number; total: number; previous: NeighbourLesson | null; next: NeighbourLesson | null };
}

/** Students only ever see published content; admins see everything, which is how the dashboard previews drafts. */
const publishedOnlyFor = (viewer: UserRecord | undefined): boolean => viewer?.role !== "admin";

/**
 * The order the course page prints: modules by their own number, lessons within each module by theirs.
 * Previous/next must follow exactly that order, or a learner clicks "next" and lands somewhere else on the page.
 */
async function orderedLessons(
  repo: Repository,
  courseId: string,
  modules: ModuleRecord[],
  publishedOnly: boolean
): Promise<LessonRecord[]> {
  const lessons = await repo.lessons.listByCourse(courseId, publishedOnly);
  const byModule = new Map<string, LessonRecord[]>();
  for (const lesson of lessons) {
    const bucket = byModule.get(lesson.moduleId);
    if (bucket) bucket.push(lesson);
    else byModule.set(lesson.moduleId, [lesson]);
  }
  const ordered: LessonRecord[] = [];
  for (const module of modules.slice().sort((a, b) => a.orderNumber - b.orderNumber)) {
    const bucket = byModule.get(module.id);
    if (!bucket) continue;
    ordered.push(...bucket.sort((a, b) => a.orderNumber - b.orderNumber));
    byModule.delete(module.id);
  }
  // A lesson whose module row is missing still belongs to the course; keep it reachable rather than dropping it.
  for (const bucket of byModule.values()) ordered.push(...bucket.sort((a, b) => a.orderNumber - b.orderNumber));
  return ordered;
}

const neighbour = (lesson: LessonRecord | undefined): NeighbourLesson | null =>
  lesson ? { id: lesson.id, title: lesson.title, orderNumber: lesson.orderNumber } : null;

export function createLessonsService({ repo }: { repo: Repository }) {
  const languageOf = async (course: CourseRecord): Promise<Language | null> => {
    const languages = await repo.languages.listAll();
    return languages.find((language) => language.id === course.languageId) ?? null;
  };

  return {
    async getLesson(lessonId: string, viewer: UserRecord | undefined): Promise<LessonDetail> {
      const lesson = await repo.lessons.findById(lessonId);
      if (!lesson) throw AppError.notFound("That lesson does not exist");

      const course = await repo.courses.findById(lesson.courseId);
      const publishedOnly = publishedOnlyFor(viewer);
      if (!course) throw AppError.notFound("That lesson does not exist");
      if (publishedOnly && (!lesson.isPublished || !course.isPublished)) {
        throw AppError.notFound("That lesson does not exist");
      }

      const modules = await repo.modules.listByCourse(course.id);
      const [language, sequence, vocabulary, grammar, quiz] = await Promise.all([
        languageOf(course),
        orderedLessons(repo, course.id, modules, publishedOnly),
        repo.vocabulary.listByLesson(lesson.id),
        repo.grammar.listByLesson(lesson.id),
        repo.quizzes.findByLesson(lesson.id)
      ]);

      const index = sequence.findIndex((row) => row.id === lesson.id);
      const position = index >= 0 ? index + 1 : lesson.orderNumber;
      const moduleRow = modules.find((row) => row.id === lesson.moduleId) ?? null;
      const questions = quiz ? await repo.questions.listByQuiz(quiz.id) : [];
      const progressRow = viewer
        ? (await repo.progress.listForUser(viewer.id)).find((row) => row.lessonId === lesson.id) ?? null
        : null;

      return {
        id: lesson.id,
        title: lesson.title,
        description: lesson.description,
        content: lesson.content,
        objectives: [...lesson.objectives],
        completionCriteria: lesson.completionCriteria,
        orderNumber: lesson.orderNumber,
        isPublished: lesson.isPublished,
        course: {
          id: course.id,
          title: course.title,
          level: course.level,
          language: language ? { id: language.id, name: language.name, code: language.code } : null
        },
        module: moduleRow ? { id: moduleRow.id, title: moduleRow.title, orderNumber: moduleRow.orderNumber } : null,
        vocabulary: vocabulary.map((row) => ({
          id: row.id,
          word: row.word,
          translation: row.translation,
          definition: row.definition,
          example: row.example,
          pronunciationUrl: row.pronunciationUrl,
          imageUrl: row.imageUrl
        })),
        grammar: grammar.map((row) => ({
          id: row.id,
          title: row.title,
          explanation: row.explanation,
          rules: [...row.rules],
          examples: [...row.examples]
        })),
        // The answer key lives on the quiz endpoints, never in the lesson payload.
        quiz: quiz ? { id: quiz.id, title: quiz.title, passingScore: quiz.passingScore, questionCount: questions.length } : null,
        progress: progressRow ? { status: progressRow.status, completedAt: progressRow.completedAt } : null,
        navigation: {
          position,
          total: index >= 0 ? sequence.length : 1,
          previous: index > 0 ? neighbour(sequence[index - 1]) : null,
          next: index >= 0 ? neighbour(sequence[index + 1]) : null
        }
      };
    }
  };
}

export type LessonsService = ReturnType<typeof createLessonsService>;
