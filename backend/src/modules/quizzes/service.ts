import type {
  AnswerRecord,
  CourseRecord,
  LessonRecord,
  QuestionRecord,
  QuizRecord,
  Repository,
  UserRecord
} from "../../repo/types.js";
import { AppError } from "../../utils/errors.js";
import { gradeQuiz, type GradedAnswer, type GradedQuiz, type SubmittedAnswer } from "../../utils/scoring.js";

export interface QuizOption {
  id: string;
  text: string;
}

export interface QuizQuestion {
  id: string;
  questionText: string;
  questionType: QuestionRecord["questionType"];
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
  result: {
    score: number;
    correct: number;
    total: number;
    passed: boolean;
    answers: GradedAnswer[];
  };
}

export interface QuizResults {
  quiz: { id: string; title: string; passingScore: number };
  attempts: AttemptSummary[];
  bestScore: number | null;
  passed: boolean;
}

interface LoadedQuiz {
  quiz: QuizRecord;
  lesson: LessonRecord;
  course: CourseRecord;
  questions: QuestionRecord[];
  answers: AnswerRecord[];
}

/** Students only ever see published content; admins see everything, which is how the dashboard previews drafts. */
const publishedOnlyFor = (viewer: UserRecord | undefined): boolean => viewer?.role !== "admin";

const summaryOf = (row: { id: string; score: number; passed: boolean; answersJson: string; completedAt: string }): AttemptSummary => {
  // The graded answers were stored verbatim, so the counts come from what was actually marked, not from the score.
  let correct = 0;
  let total = 0;
  try {
    const graded = JSON.parse(row.answersJson) as GradedAnswer[];
    if (Array.isArray(graded)) {
      total = graded.length;
      correct = graded.filter((answer) => answer?.correct === true).length;
    }
  } catch {
    correct = 0;
  }
  return { id: row.id, score: row.score, passed: row.passed, correct, total, completedAt: row.completedAt };
};

export function createQuizzesService({
  repo,
  now = () => new Date().toISOString()
}: {
  repo: Repository;
  now?: () => string;
}) {
  async function load(quizId: string, viewer: UserRecord | undefined): Promise<LoadedQuiz> {
    const quiz = await repo.quizzes.findById(quizId);
    if (!quiz) throw AppError.notFound("That quiz does not exist");

    const lesson = await repo.lessons.findById(quiz.lessonId);
    if (!lesson) throw AppError.notFound("That quiz does not exist");
    const course = await repo.courses.findById(lesson.courseId);
    if (!course) throw AppError.notFound("That quiz does not exist");

    // 404, not 403: a learner should not be able to confirm that a draft quiz exists.
    if (publishedOnlyFor(viewer) && (!lesson.isPublished || !course.isPublished)) {
      throw AppError.notFound("That quiz does not exist");
    }

    const [questions, answers] = await Promise.all([repo.questions.listByQuiz(quiz.id), repo.answers.listByQuiz(quiz.id)]);
    return { quiz, lesson, course, questions, answers };
  }

  const publicQuiz = (loaded: LoadedQuiz): QuizDetail => ({
    id: loaded.quiz.id,
    title: loaded.quiz.title,
    passingScore: loaded.quiz.passingScore,
    questionCount: loaded.questions.length,
    totalPoints: loaded.questions.reduce((sum, question) => sum + question.points, 0),
    lesson: { id: loaded.lesson.id, title: loaded.lesson.title },
    course: { id: loaded.course.id, title: loaded.course.title },
    // Options carry their text and id only. `isCorrect`, `matchKey` and the answer rows never leave the server.
    questions: loaded.questions.map((question) => ({
      id: question.id,
      questionText: question.questionText,
      questionType: question.questionType,
      points: question.points,
      orderNumber: question.orderNumber,
      options: loaded.answers
        .filter((answer) => answer.questionId === question.id)
        .map((answer) => ({ id: answer.id, text: answer.answerText }))
    }))
  });

  async function attemptsFor(userId: string, quizId: string): Promise<AttemptSummary[]> {
    const all = await repo.attempts.listForUser(userId);
    return all
      .filter((attempt) => attempt.quizId === quizId)
      .map((attempt) => summaryOf(attempt));
  }

  return {
    async getQuiz(quizId: string, viewer: UserRecord | undefined): Promise<QuizDetail> {
      return publicQuiz(await load(quizId, viewer));
    },

    async submit(
      quizId: string,
      user: UserRecord,
      submitted: SubmittedAnswer[]
    ): Promise<SubmitResult> {
      const loaded = await load(quizId, user);
      if (loaded.questions.length === 0) {
        throw AppError.badRequest("This quiz has no questions yet, so there is nothing to mark");
      }

      const graded: GradedQuiz = gradeQuiz(loaded.questions, loaded.answers, submitted, loaded.quiz.passingScore);
      const recorded = await repo.attempts.record({
        userId: user.id,
        quizId: loaded.quiz.id,
        score: graded.score,
        passed: graded.passed,
        answersJson: JSON.stringify(graded.answers),
        completedAt: now()
      });

      const attempts = await attemptsFor(user.id, loaded.quiz.id);
      const best = attempts.reduce((top, attempt) => Math.max(top, attempt.score), 0);

      return {
        quiz: { id: loaded.quiz.id, title: loaded.quiz.title, passingScore: loaded.quiz.passingScore },
        attempt: summaryOf(recorded),
        attemptNumber: attempts.length,
        bestScore: best,
        result: {
          score: graded.score,
          correct: graded.correct,
          total: graded.total,
          passed: graded.passed,
          answers: graded.answers
        }
      };
    },

    async results(quizId: string, user: UserRecord): Promise<QuizResults> {
      const loaded = await load(quizId, user);
      const attempts = await attemptsFor(user.id, loaded.quiz.id);
      const bestScore = attempts.length === 0 ? null : attempts.reduce((top, attempt) => Math.max(top, attempt.score), 0);
      return {
        quiz: { id: loaded.quiz.id, title: loaded.quiz.title, passingScore: loaded.quiz.passingScore },
        attempts,
        bestScore,
        passed: attempts.some((attempt) => attempt.passed)
      };
    }
  };
}

export type QuizzesService = ReturnType<typeof createQuizzesService>;
