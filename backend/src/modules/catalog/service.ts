import type { CourseRecord, Language, Level, ProgressStatus, Repository, UserLanguageRecord, UserRecord } from "../../repo/types.js";
import { AppError } from "../../utils/errors.js";
import { completionPercent } from "../../utils/progress.js";
import type { CourseQuery, PreferenceInput } from "./schemas.js";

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

export interface LessonSummary {
  id: string;
  title: string;
  description: string;
  objectives: string[];
  orderNumber: number;
  /** The signed-in learner's own progress. Anonymous visitors always read `not_started`. */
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
  /** Null for an anonymous visitor: there is no learner, so there is no percentage to print. */
  progress: { totalLessons: number; completedLessons: number; inProgressLessons: number; percent: number } | null;
}

export interface PreferenceResult {
  created: boolean;
  preference: {
    id: string;
    languageId: string;
    language: { id: string; name: string; code: string } | null;
    proficiencyLevel: Level;
    learningGoal: string;
    isPrimary: boolean;
  };
}

/** Students only ever see published content; admins see everything, which is how the dashboard previews drafts. */
const publishedOnlyFor = (viewer: UserRecord | undefined): boolean => viewer?.role !== "admin";

const toLesson = (
  row: { id: string; title: string; description: string; objectives: string[]; orderNumber: number },
  status: ProgressStatus
): LessonSummary => ({
  id: row.id,
  title: row.title,
  description: row.description,
  objectives: [...row.objectives],
  orderNumber: row.orderNumber,
  status,
  completed: status === "completed"
});

const presentPreference = (row: UserLanguageRecord, languages: Map<string, Language>): PreferenceResult["preference"] => {
  const language = languages.get(row.languageId) ?? null;
  return {
    id: row.id,
    languageId: row.languageId,
    language: language ? { id: language.id, name: language.name, code: language.code } : null,
    proficiencyLevel: row.proficiencyLevel,
    learningGoal: row.learningGoal,
    isPrimary: row.isPrimary
  };
};

export function createCatalogService({ repo }: { repo: Repository }) {
  const languageIndex = async (): Promise<Map<string, Language>> => {
    const all = await repo.languages.listAll();
    return new Map(all.map((language) => [language.id, language]));
  };

  /** Accepts either the stored id (`lang_es`) or the code (`es`), because both are printed in the spec and URLs. */
  const resolveLanguage = async (reference: string): Promise<Language> => {
    const byId = await repo.languages.findById(reference);
    if (byId) return byId;
    const byCode = await repo.languages.findByCode(reference.toLowerCase());
    if (byCode) return byCode;
    throw AppError.notFound("We could not find that language");
  };

  const summarise = async (
    course: CourseRecord,
    languages: Map<string, Language>,
    publishedOnly: boolean
  ): Promise<CourseSummary> => {
    const [modules, lessons] = await Promise.all([
      repo.modules.listByCourse(course.id),
      repo.lessons.listByCourse(course.id, publishedOnly)
    ]);
    const language = languages.get(course.languageId) ?? null;
    return {
      id: course.id,
      title: course.title,
      description: course.description,
      level: course.level,
      languageId: course.languageId,
      language: language ? { id: language.id, name: language.name, code: language.code } : null,
      moduleCount: modules.length,
      lessonCount: lessons.length
    };
  };

  return {
    async listLanguages(): Promise<Language[]> {
      const languages = await repo.languages.list();
      return languages.filter((language) => language.isActive);
    },

    async listPreferences(userId: string): Promise<PreferenceResult["preference"][]> {
      const [preferences, languages] = await Promise.all([repo.userLanguages.listForUser(userId), languageIndex()]);
      // The language the learner chose last is the one the product leads with, so it sorts first.
      return preferences
        .map((row) => presentPreference(row, languages))
        .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary));
    },

    async savePreference(userId: string, input: PreferenceInput): Promise<PreferenceResult> {
      const language = await resolveLanguage(input.languageId);
      if (!language.isActive) throw AppError.badRequest("That language is not open for enrolment", [
        { field: "languageId", message: "Choose an active language" }
      ]);
      const existing = await repo.userLanguages.listForUser(userId);
      const already = existing.some((row) => row.languageId === language.id);
      const saved = await repo.userLanguages.upsert({
        userId,
        languageId: language.id,
        proficiencyLevel: input.proficiencyLevel,
        learningGoal: input.learningGoal
      });
      const languages = await languageIndex();
      return { created: !already, preference: presentPreference(saved, languages) };
    },

    async listCourses(filter: CourseQuery, viewer: UserRecord | undefined): Promise<{ courses: CourseSummary[]; language: Language | null }> {
      const language = filter.language ? await resolveLanguage(filter.language) : null;
      if (language && !language.isActive) throw AppError.notFound("We could not find that language");
      const rows = await repo.courses.list({
        languageId: language?.id,
        level: filter.level,
        publishedOnly: publishedOnlyFor(viewer)
      });
      const languages = await languageIndex();
      const courses = await Promise.all(rows.map((course) => summarise(course, languages, publishedOnlyFor(viewer))));
      courses.sort((a, b) => a.title.localeCompare(b.title));
      return { courses, language };
    },

    async getCourse(courseId: string, viewer: UserRecord | undefined): Promise<CourseDetail> {
      const course = await repo.courses.findById(courseId);
      const publishedOnly = publishedOnlyFor(viewer);
      if (!course || (publishedOnly && !course.isPublished)) {
        throw AppError.notFound("That course does not exist");
      }
      const [languages, modules, lessons, progressRows] = await Promise.all([
        languageIndex(),
        repo.modules.listByCourse(course.id),
        repo.lessons.listByCourse(course.id, publishedOnly),
        viewer ? repo.progress.listForUser(viewer.id) : Promise.resolve([])
      ]);
      const statusOf = (lessonId: string): ProgressStatus =>
        progressRows.find((row) => row.lessonId === lessonId)?.status ?? "not_started";
      const grouped: ModuleSummary[] = modules
        .slice()
        .sort((a, b) => a.orderNumber - b.orderNumber)
        .map((module) => ({
          id: module.id,
          title: module.title,
          orderNumber: module.orderNumber,
          lessons: lessons
            .filter((lesson) => lesson.moduleId === module.id)
            .sort((a, b) => a.orderNumber - b.orderNumber)
            .map((lesson) => toLesson(lesson, statusOf(lesson.id)))
        }))
        .filter((module) => (publishedOnly ? module.lessons.length > 0 : true));
      const summary = await summarise(course, languages, publishedOnly);
      const progress = viewer
        ? completionPercent(
            lessons.map((lesson) => lesson.id),
            progressRows
          )
        : null;
      return {
        ...summary,
        moduleCount: grouped.length,
        lessonCount: grouped.reduce((n, m) => n + m.lessons.length, 0),
        modules: grouped,
        progress
      };
    }
  };
}

export type CatalogService = ReturnType<typeof createCatalogService>;
