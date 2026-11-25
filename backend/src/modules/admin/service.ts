import type { Repository, UserRecord } from "../../repo/types.js";
import { AppError } from "../../utils/errors.js";
import type {
  CourseCreate,
  CourseUpdate,
  GrammarCreate,
  GrammarUpdate,
  LessonCreate,
  LessonUpdate,
  ModuleCreate,
  ModuleUpdate,
  QuestionInput,
  QuizCreate,
  QuizUpdate,
  UserUpdate,
  VocabularyCreate,
  VocabularyUpdate
} from "./schemas.js";

const publicUser = (user: UserRecord) => ({
  id: user.id,
  firstName: user.firstName,
  lastName: user.lastName,
  email: user.email,
  role: user.role,
  disabled: user.disabled,
  nativeLanguageId: user.nativeLanguageId,
  createdAt: user.createdAt
});

const nextOrder = (numbers: number[]): number => (numbers.length === 0 ? 1 : Math.max(...numbers) + 1);

/**
 * Admin reads and writes. The router has already established the caller is an admin; the rules kept
 * here are the ones that depend on the data rather than the session — an admin may not lock the
 * platform out of its last administrator, a quiz is one per lesson, and a lesson inherits its course
 * from the module it is filed under rather than from anything the browser claims (D-10).
 */
export function createAdminService({ repo }: { repo: Repository }) {
  return {
    async overview() {
      const health = await repo.health();
      const [users, languages] = await Promise.all([repo.users.list(), repo.languages.listAll()]);
      const courses = await repo.courses.list({ publishedOnly: false });
      return {
        counts: health.counts,
        activeLanguages: languages.filter((language) => language.isActive).length,
        publishedCourses: courses.filter((course) => course.isPublished).length,
        adminCount: users.filter((user) => user.role === "admin" && !user.disabled).length,
        studentCount: users.filter((user) => user.role === "student").length
      };
    },

    async listUsers() {
      const users = await repo.users.list();
      const rows = await Promise.all(
        users.map(async (user) => {
          const [progress, attempts] = await Promise.all([repo.progress.listForUser(user.id), repo.attempts.listForUser(user.id)]);
          return {
            ...publicUser(user),
            completedLessons: progress.filter((row) => row.status === "completed").length,
            attempts: attempts.length
          };
        })
      );
      return rows;
    },

    async updateUser(actorId: string, id: string, patch: UserUpdate) {
      const target = await repo.users.findById(id);
      if (!target) throw AppError.notFound("That account does not exist");
      const removingAdmin =
        target.role === "admin" && !target.disabled && ((patch.role !== undefined && patch.role !== "admin") || patch.disabled === true);
      if (target.id === actorId && removingAdmin) {
        throw AppError.badRequest("You cannot remove your own admin access", [
          { field: "role", message: "Ask another admin to change your role" }
        ]);
      }
      if (removingAdmin) {
        const admins = (await repo.users.list()).filter((user) => user.role === "admin" && !user.disabled);
        if (admins.length <= 1) {
          throw AppError.badRequest("The platform needs at least one active admin", [
            { field: "role", message: "Promote another account to admin first" }
          ]);
        }
      }
      const updated = await repo.users.update(id, patch);
      return publicUser(updated);
    },

    async listCourses() {
      const [courses, languages] = await Promise.all([
        repo.courses.list({ publishedOnly: false }),
        repo.languages.listAll()
      ]);
      const rows = await Promise.all(
        courses.map(async (course) => {
          const [modules, lessons] = await Promise.all([
            repo.modules.listByCourse(course.id),
            repo.lessons.listByCourse(course.id, false)
          ]);
          return {
            ...course,
            language: languages.find((language) => language.id === course.languageId) ?? null,
            moduleCount: modules.length,
            lessonCount: lessons.length,
            publishedLessons: lessons.filter((lesson) => lesson.isPublished).length
          };
        })
      );
      return rows.sort((a, b) => a.title.localeCompare(b.title));
    },

    async courseDetail(id: string) {
      const course = await repo.courses.findById(id);
      if (!course) throw AppError.notFound("That course does not exist");
      const [languages, modules, lessons] = await Promise.all([
        repo.languages.listAll(),
        repo.modules.listByCourse(course.id),
        repo.lessons.listByCourse(course.id, false)
      ]);
      return {
        ...course,
        language: languages.find((language) => language.id === course.languageId) ?? null,
        modules: modules.map((module) => ({
          ...module,
          lessons: lessons
            .filter((lesson) => lesson.moduleId === module.id)
            .map((lesson) => ({
              id: lesson.id,
              title: lesson.title,
              orderNumber: lesson.orderNumber,
              isPublished: lesson.isPublished
            }))
        }))
      };
    },

    async createCourse(input: CourseCreate) {
      const language = await repo.languages.findById(input.languageId);
      if (!language) throw AppError.badRequest("Choose an existing language", [{ field: "languageId", message: "Unknown language" }]);
      return repo.courses.create({
        languageId: language.id,
        title: input.title,
        description: input.description ?? "",
        level: input.level,
        isPublished: input.isPublished ?? false
      });
    },

    async updateCourse(id: string, patch: CourseUpdate) {
      const course = await repo.courses.findById(id);
      if (!course) throw AppError.notFound("That course does not exist");
      return repo.courses.update(id, patch);
    },

    async createModule(courseId: string, input: ModuleCreate) {
      const course = await repo.courses.findById(courseId);
      if (!course) throw AppError.notFound("That course does not exist");
      const existing = await repo.modules.listByCourse(courseId);
      return repo.modules.create({
        courseId,
        title: input.title,
        orderNumber: input.orderNumber ?? nextOrder(existing.map((module) => module.orderNumber))
      });
    },

    async updateModule(id: string, patch: ModuleUpdate) {
      const modules = await Promise.all(
        (await repo.courses.list({ publishedOnly: false })).map((course) => repo.modules.listByCourse(course.id))
      );
      if (!modules.flat().some((module) => module.id === id)) throw AppError.notFound("That module does not exist");
      return repo.modules.update(id, patch);
    },

    async createLessonInModule(input: LessonCreate) {
      const modules = (
        await Promise.all((await repo.courses.list({ publishedOnly: false })).map((course) => repo.modules.listByCourse(course.id)))
      ).flat();
      const parent = modules.find((module) => module.id === input.moduleId);
      if (!parent) {
        throw AppError.badRequest("Choose an existing module", [{ field: "moduleId", message: "Unknown module" }]);
      }
      const siblings = await repo.lessons.listByCourse(parent.courseId, false);
      return repo.lessons.create({
        courseId: parent.courseId,
        moduleId: parent.id,
        title: input.title,
        description: input.description ?? "",
        objectives: input.objectives ?? [],
        content: input.content ?? "",
        completionCriteria: input.completionCriteria ?? "",
        orderNumber: input.orderNumber ?? nextOrder(siblings.map((lesson) => lesson.orderNumber)),
        isPublished: input.isPublished ?? false
      });
    },

    async lessonDetail(id: string) {
      const lesson = await repo.lessons.findById(id);
      if (!lesson) throw AppError.notFound("That lesson does not exist");
      const [vocabulary, grammar, quiz, course] = await Promise.all([
        repo.vocabulary.listByLesson(id),
        repo.grammar.listByLesson(id),
        repo.quizzes.findByLesson(id),
        repo.courses.findById(lesson.courseId)
      ]);
      const quizQuestions = quiz ? await repo.questions.listByQuiz(quiz.id) : [];
      const answers = quiz ? await repo.answers.listByQuiz(quiz.id) : [];
      return {
        ...lesson,
        course: course ? { id: course.id, title: course.title, level: course.level } : null,
        vocabulary,
        grammar,
        quiz: quiz
          ? {
              ...quiz,
              questions: quizQuestions.map((question) => ({
                ...question,
                answers: answers.filter((answer) => answer.questionId === question.id)
              }))
            }
          : null
      };
    },

    async updateLesson(id: string, patch: LessonUpdate) {
      const lesson = await repo.lessons.findById(id);
      if (!lesson) throw AppError.notFound("That lesson does not exist");
      if (patch.moduleId && patch.moduleId !== lesson.moduleId) {
        const modules = await repo.modules.listByCourse(lesson.courseId);
        if (!modules.some((module) => module.id === patch.moduleId)) {
          throw AppError.badRequest("That module belongs to another course", [
            { field: "moduleId", message: "Choose a module in this course" }
          ]);
        }
      }
      return repo.lessons.update(id, patch);
    },

    async addVocabulary(lessonId: string, input: VocabularyCreate) {
      const lesson = await repo.lessons.findById(lessonId);
      if (!lesson) throw AppError.notFound("That lesson does not exist");
      return repo.vocabulary.create({
        lessonId,
        word: input.word,
        translation: input.translation,
        definition: input.definition ?? "",
        example: input.example ?? "",
        pronunciationUrl: input.pronunciationUrl ?? null,
        imageUrl: input.imageUrl ?? null
      });
    },

    async updateVocabulary(id: string, patch: VocabularyUpdate) {
      const existing = await findVocabulary(repo, id);
      if (!existing) throw AppError.notFound("That word does not exist");
      return repo.vocabulary.update(id, patch);
    },

    async removeVocabulary(id: string) {
      const existing = await findVocabulary(repo, id);
      if (!existing) throw AppError.notFound("That word does not exist");
      await repo.vocabulary.remove(id);
    },

    async addGrammar(lessonId: string, input: GrammarCreate) {
      const lesson = await repo.lessons.findById(lessonId);
      if (!lesson) throw AppError.notFound("That lesson does not exist");
      return repo.grammar.create({
        lessonId,
        title: input.title,
        explanation: input.explanation,
        rules: input.rules ?? [],
        examples: input.examples ?? []
      });
    },

    async updateGrammar(id: string, patch: GrammarUpdate) {
      const existing = await findGrammar(repo, id);
      if (!existing) throw AppError.notFound("That grammar topic does not exist");
      return repo.grammar.update(id, patch);
    },

    async removeGrammar(id: string) {
      const existing = await findGrammar(repo, id);
      if (!existing) throw AppError.notFound("That grammar topic does not exist");
      await repo.grammar.remove(id);
    },

    async createQuiz(lessonId: string, input: QuizCreate) {
      const lesson = await repo.lessons.findById(lessonId);
      if (!lesson) throw AppError.notFound("That lesson does not exist");
      const existing = await repo.quizzes.findByLesson(lessonId);
      if (existing) throw AppError.conflict("That lesson already has a quiz");
      return repo.quizzes.create({ lessonId, title: input.title, passingScore: input.passingScore ?? 70 });
    },

    async updateQuiz(id: string, patch: QuizUpdate) {
      const quiz = await repo.quizzes.findById(id);
      if (!quiz) throw AppError.notFound("That quiz does not exist");
      return repo.quizzes.update(id, patch);
    },

    async addQuestion(quizId: string, input: QuestionInput) {
      const quiz = await repo.quizzes.findById(quizId);
      if (!quiz) throw AppError.notFound("That quiz does not exist");
      if (input.orderNumber !== undefined) {
        const clash = (await repo.questions.listByQuiz(quizId)).some((question) => question.orderNumber === input.orderNumber);
        if (clash) {
          throw AppError.badRequest("Another question already has that position", [
            { field: "orderNumber", message: "Use a free position" }
          ]);
        }
      }
      const existing = await repo.questions.listByQuiz(quizId);
      const question = await repo.questions.create({
        quizId,
        questionText: input.questionText,
        questionType: input.questionType,
        points: input.points ?? 1,
        orderNumber: input.orderNumber ?? nextOrder(existing.map((row) => row.orderNumber))
      });
      const answers = await repo.answers.replaceForQuestion(
        question.id,
        input.answers.map((answer) => ({
          answerText: answer.answerText,
          isCorrect: answer.isCorrect,
          matchKey: answer.matchKey ?? null
        }))
      );
      return { ...question, answers };
    },

    async updateQuestion(id: string, input: QuestionInput) {
      const question = await repo.questions.findById(id);
      if (!question) throw AppError.notFound("That question does not exist");
      if (input.orderNumber !== undefined && input.orderNumber !== question.orderNumber) {
        const clash = (await repo.questions.listByQuiz(question.quizId)).some(
          (row) => row.id !== id && row.orderNumber === input.orderNumber
        );
        if (clash) {
          throw AppError.badRequest("Another question already has that position", [
            { field: "orderNumber", message: "Use a free position" }
          ]);
        }
      }
      const updated = await repo.questions.update(id, {
        questionText: input.questionText,
        questionType: input.questionType,
        points: input.points ?? question.points,
        orderNumber: input.orderNumber ?? question.orderNumber
      });
      const answers = await repo.answers.replaceForQuestion(
        id,
        input.answers.map((answer) => ({
          answerText: answer.answerText,
          isCorrect: answer.isCorrect,
          matchKey: answer.matchKey ?? null
        }))
      );
      return { ...updated, answers };
    },

    async removeQuestion(id: string) {
      const question = await findQuestion(repo, id);
      if (!question) throw AppError.notFound("That question does not exist");
      await repo.questions.remove(id);
      return { id };
    }
  };
}

const findVocabulary = (repo: Repository, id: string) => repo.vocabulary.findById(id);
const findGrammar = (repo: Repository, id: string) => repo.grammar.findById(id);
const findQuestion = (repo: Repository, id: string) => repo.questions.findById(id);
