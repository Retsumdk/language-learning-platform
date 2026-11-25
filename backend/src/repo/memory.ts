import { randomUUID } from "node:crypto";
import { RepoConflictError, RepoForeignKeyError, RepoNotFoundError } from "./errors.js";
import type {
  AnswerRecord,
  AttemptRecord,
  CourseRecord,
  GrammarTopicRecord,
  HealthSnapshot,
  LanguageRecord,
  LessonRecord,
  ModuleRecord,
  NewUser,
  ProgressRecord,
  QuestionRecord,
  QuizRecord,
  Repository,
  UserRecord,
  UserLanguageRecord,
  VocabularyRecord
} from "./types.js";

export interface SeedContent {
  languages: LanguageRecord[];
  courses: Array<{
    course: CourseRecord;
    modules: ModuleRecord[];
    lessons: Array<{
      lesson: LessonRecord;
      vocabulary: VocabularyRecord[];
      grammar: GrammarTopicRecord[];
      quiz?: { quiz: QuizRecord; questions: Array<{ question: QuestionRecord; answers: AnswerRecord[] }> };
    }>;
  }>;
  users?: Array<Omit<UserRecord, "id" | "createdAt">>;
}

const normaliseEmail = (email: string): string => email.trim().toLowerCase();
const clone = <T>(row: T): T => JSON.parse(JSON.stringify(row)) as T;

/**
 * In-memory adapter. It is the storage under tests and under the hosted demo, which is why it
 * implements the whole Repository contract rather than just the routes M1 exposes: the service
 * code must behave identically whichever adapter sits behind it.
 */
export class MemoryRepository implements Repository {
  readonly kind = "memory" as const;

  private userRows: UserRecord[] = [];
  private languageRows: LanguageRecord[] = [];
  private userLanguageRows: UserLanguageRecord[] = [];
  private courseRows: CourseRecord[] = [];
  private moduleRows: ModuleRecord[] = [];
  private lessonRows: LessonRecord[] = [];
  private vocabularyRows: VocabularyRecord[] = [];
  private grammarRows: GrammarTopicRecord[] = [];
  private quizRows: QuizRecord[] = [];
  private questionRows: QuestionRecord[] = [];
  private answerRows: AnswerRecord[] = [];
  private progressRows: ProgressRecord[] = [];
  private attemptRows: AttemptRecord[] = [];

  readonly users = {
    create: async (input: NewUser): Promise<UserRecord> => {
      const email = normaliseEmail(input.email);
      if (this.userRows.some((u) => u.email === email)) {
        throw new RepoConflictError("email", "email already registered");
      }
      if (input.nativeLanguageId && !this.languageRows.some((l) => l.id === input.nativeLanguageId)) {
        throw new RepoForeignKeyError("nativeLanguageId");
      }
      const row: UserRecord = {
        id: randomUUID(),
        firstName: input.firstName.trim(),
        lastName: input.lastName.trim(),
        email,
        passwordHash: input.passwordHash,
        role: input.role,
        nativeLanguageId: input.nativeLanguageId,
        disabled: false,
        createdAt: new Date().toISOString()
      };
      this.userRows.push(row);
      return clone(row);
    },
    findByEmail: async (email: string): Promise<UserRecord | null> => {
      const row = this.userRows.find((u) => u.email === normaliseEmail(email));
      return row ? clone(row) : null;
    },
    findById: async (id: string): Promise<UserRecord | null> => {
      const row = this.userRows.find((u) => u.id === id);
      return row ? clone(row) : null;
    },
    list: async (): Promise<UserRecord[]> =>
      this.userRows.slice().sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1)).map(clone),
    update: async (
      id: string,
      patch: Partial<Pick<UserRecord, "firstName" | "lastName" | "role" | "disabled" | "nativeLanguageId" | "passwordHash">>
    ): Promise<UserRecord> => {
      const row = this.userRows.find((u) => u.id === id);
      if (!row) throw new RepoNotFoundError("user", id);
      if (patch.nativeLanguageId && !this.languageRows.some((l) => l.id === patch.nativeLanguageId)) {
        throw new RepoForeignKeyError("nativeLanguageId");
      }
      Object.assign(row, patch);
      return clone(row);
    }
  };

  readonly languages = {
    list: async (): Promise<LanguageRecord[]> =>
      this.languageRows.filter((l) => l.isActive).map(clone),
    listAll: async (): Promise<LanguageRecord[]> => this.languageRows.map(clone),
    findById: async (id: string): Promise<LanguageRecord | null> => {
      const row = this.languageRows.find((l) => l.id === id);
      return row ? clone(row) : null;
    },
    findByCode: async (code: string): Promise<LanguageRecord | null> => {
      const row = this.languageRows.find((l) => l.code === code.toLowerCase());
      return row ? clone(row) : null;
    },
    create: async (input: { name: string; code: string; isActive?: boolean }): Promise<LanguageRecord> => {
      const code = input.code.trim().toLowerCase();
      if (this.languageRows.some((l) => l.code === code)) throw new RepoConflictError("code", "language code already exists");
      const row: LanguageRecord = { id: randomUUID(), name: input.name.trim(), code, isActive: input.isActive ?? true };
      this.languageRows.push(row);
      return clone(row);
    }
  };

  readonly userLanguages = {
    listForUser: async (userId: string): Promise<UserLanguageRecord[]> =>
      this.userLanguageRows
        .filter((r) => r.userId === userId)
        .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary))
        .map(clone),
    upsert: async (input: {
      userId: string;
      languageId: string;
      proficiencyLevel: UserLanguageRecord["proficiencyLevel"];
      learningGoal: string;
    }): Promise<UserLanguageRecord> => {
      if (!this.userRows.some((u) => u.id === input.userId)) throw new RepoForeignKeyError("userId");
      if (!this.languageRows.some((l) => l.id === input.languageId)) throw new RepoForeignKeyError("languageId");
      const existing = this.userLanguageRows.find((r) => r.userId === input.userId && r.languageId === input.languageId);
      if (existing) {
        existing.proficiencyLevel = input.proficiencyLevel;
        existing.learningGoal = input.learningGoal;
        for (const other of this.userLanguageRows) {
          if (other.userId === input.userId) other.isPrimary = other.id === existing.id;
        }
        return clone(existing);
      }
      const row: UserLanguageRecord = { id: randomUUID(), ...input, isPrimary: true };
      for (const other of this.userLanguageRows) {
        if (other.userId === input.userId) other.isPrimary = false;
      }
      this.userLanguageRows.push(row);
      return clone(row);
    }
  };

  readonly courses = {
    list: async (filter: { languageId?: string; level?: string; publishedOnly: boolean }): Promise<CourseRecord[]> =>
      this.courseRows
        .filter((c) => (filter.publishedOnly ? c.isPublished : true))
        .filter((c) => (filter.languageId ? c.languageId === filter.languageId : true))
        .filter((c) => (filter.level ? c.level === filter.level : true))
        .map(clone),
    findById: async (id: string): Promise<CourseRecord | null> => {
      const row = this.courseRows.find((c) => c.id === id);
      return row ? clone(row) : null;
    },
    create: async (input: Omit<CourseRecord, "id">): Promise<CourseRecord> => {
      if (!this.languageRows.some((l) => l.id === input.languageId)) throw new RepoForeignKeyError("languageId");
      const row: CourseRecord = { ...input, id: randomUUID() };
      this.courseRows.push(row);
      return clone(row);
    },
    update: async (id: string, patch: Partial<Omit<CourseRecord, "id">>): Promise<CourseRecord> => {
      const row = this.courseRows.find((c) => c.id === id);
      if (!row) throw new RepoNotFoundError("course", id);
      Object.assign(row, patch);
      return clone(row);
    }
  };

  readonly modules = {
    listByCourse: async (courseId: string): Promise<ModuleRecord[]> =>
      this.moduleRows.filter((m) => m.courseId === courseId).sort((a, b) => a.orderNumber - b.orderNumber).map(clone),
    findById: async (id: string): Promise<ModuleRecord | null> => {
      const row = this.moduleRows.find((m) => m.id === id);
      return row ? clone(row) : null;
    },
    create: async (input: Omit<ModuleRecord, "id">): Promise<ModuleRecord> => {
      if (!this.courseRows.some((c) => c.id === input.courseId)) throw new RepoForeignKeyError("courseId");
      const row: ModuleRecord = { ...input, id: randomUUID() };
      this.moduleRows.push(row);
      return clone(row);
    },
    update: async (id: string, patch: Partial<Omit<ModuleRecord, "id" | "courseId">>): Promise<ModuleRecord> => {
      const row = this.moduleRows.find((m) => m.id === id);
      if (!row) throw new RepoNotFoundError("module", id);
      Object.assign(row, patch);
      return clone(row);
    }
  };

  readonly lessons = {
    listByCourse: async (courseId: string, publishedOnly: boolean): Promise<LessonRecord[]> =>
      this.lessonRows
        .filter((l) => l.courseId === courseId)
        .filter((l) => (publishedOnly ? l.isPublished : true))
        .sort((a, b) => a.orderNumber - b.orderNumber)
        .map((l) => clone({ ...l, objectives: [...l.objectives] })),
    findById: async (id: string): Promise<LessonRecord | null> => {
      const row = this.lessonRows.find((l) => l.id === id);
      return row ? clone({ ...row, objectives: [...row.objectives] }) : null;
    },
    create: async (input: Omit<LessonRecord, "id">): Promise<LessonRecord> => {
      if (!this.courseRows.some((c) => c.id === input.courseId)) throw new RepoForeignKeyError("courseId");
      if (!this.moduleRows.some((m) => m.id === input.moduleId)) throw new RepoForeignKeyError("moduleId");
      const row: LessonRecord = { ...input, objectives: [...input.objectives], id: randomUUID() };
      this.lessonRows.push(row);
      return clone(row);
    },
    update: async (id: string, patch: Partial<Omit<LessonRecord, "id">>): Promise<LessonRecord> => {
      const row = this.lessonRows.find((l) => l.id === id);
      if (!row) throw new RepoNotFoundError("lesson", id);
      Object.assign(row, patch);
      return clone({ ...row, objectives: [...row.objectives] });
    }
  };

  readonly vocabulary = {
    listByLesson: async (lessonId: string): Promise<VocabularyRecord[]> =>
      this.vocabularyRows.filter((v) => v.lessonId === lessonId).map(clone),
    findById: async (id: string): Promise<VocabularyRecord | null> => {
      const row = this.vocabularyRows.find((v) => v.id === id);
      return row ? clone(row) : null;
    },
    create: async (input: Omit<VocabularyRecord, "id">): Promise<VocabularyRecord> => {
      if (!this.lessonRows.some((l) => l.id === input.lessonId)) throw new RepoForeignKeyError("lessonId");
      const row: VocabularyRecord = { ...input, id: randomUUID() };
      this.vocabularyRows.push(row);
      return clone(row);
    },
    update: async (id: string, patch: Partial<Omit<VocabularyRecord, "id" | "lessonId">>): Promise<VocabularyRecord> => {
      const row = this.vocabularyRows.find((v) => v.id === id);
      if (!row) throw new RepoNotFoundError("vocabulary", id);
      Object.assign(row, patch);
      return clone(row);
    },
    remove: async (id: string): Promise<void> => {
      const index = this.vocabularyRows.findIndex((v) => v.id === id);
      if (index === -1) throw new RepoNotFoundError("vocabulary", id);
      this.vocabularyRows.splice(index, 1);
    }
  };

  readonly grammar = {
    listByLesson: async (lessonId: string): Promise<GrammarTopicRecord[]> =>
      this.grammarRows.filter((g) => g.lessonId === lessonId).map((g) => clone({ ...g, rules: [...g.rules], examples: [...g.examples] })),
    findById: async (id: string): Promise<GrammarTopicRecord | null> => {
      const row = this.grammarRows.find((g) => g.id === id);
      return row ? clone({ ...row, rules: [...row.rules], examples: [...row.examples] }) : null;
    },
    create: async (input: Omit<GrammarTopicRecord, "id">): Promise<GrammarTopicRecord> => {
      if (!this.lessonRows.some((l) => l.id === input.lessonId)) throw new RepoForeignKeyError("lessonId");
      const row: GrammarTopicRecord = { ...input, rules: [...input.rules], examples: [...input.examples], id: randomUUID() };
      this.grammarRows.push(row);
      return clone(row);
    },
    update: async (id: string, patch: Partial<Omit<GrammarTopicRecord, "id" | "lessonId">>): Promise<GrammarTopicRecord> => {
      const row = this.grammarRows.find((g) => g.id === id);
      if (!row) throw new RepoNotFoundError("grammar", id);
      Object.assign(row, patch);
      return clone({ ...row, rules: [...row.rules], examples: [...row.examples] });
    },
    remove: async (id: string): Promise<void> => {
      const index = this.grammarRows.findIndex((g) => g.id === id);
      if (index === -1) throw new RepoNotFoundError("grammar", id);
      this.grammarRows.splice(index, 1);
    }
  };

  readonly quizzes = {
    findByLesson: async (lessonId: string): Promise<QuizRecord | null> => {
      const row = this.quizRows.find((q) => q.lessonId === lessonId);
      return row ? clone(row) : null;
    },
    findById: async (id: string): Promise<QuizRecord | null> => {
      const row = this.quizRows.find((q) => q.id === id);
      return row ? clone(row) : null;
    },
    create: async (input: Omit<QuizRecord, "id">): Promise<QuizRecord> => {
      if (!this.lessonRows.some((l) => l.id === input.lessonId)) throw new RepoForeignKeyError("lessonId");
      if (this.quizRows.some((q) => q.lessonId === input.lessonId)) {
        throw new RepoConflictError("lessonId", "that lesson already has a quiz");
      }
      const row: QuizRecord = { ...input, id: randomUUID() };
      this.quizRows.push(row);
      return clone(row);
    },
    update: async (id: string, patch: Partial<Omit<QuizRecord, "id" | "lessonId">>): Promise<QuizRecord> => {
      const row = this.quizRows.find((q) => q.id === id);
      if (!row) throw new RepoNotFoundError("quiz", id);
      Object.assign(row, patch);
      return clone(row);
    }
  };

  readonly questions = {
    listByQuiz: async (quizId: string): Promise<QuestionRecord[]> =>
      this.questionRows.filter((q) => q.quizId === quizId).sort((a, b) => a.orderNumber - b.orderNumber).map(clone),
    findById: async (id: string): Promise<QuestionRecord | null> => {
      const row = this.questionRows.find((q) => q.id === id);
      return row ? clone(row) : null;
    },
    create: async (input: Omit<QuestionRecord, "id">): Promise<QuestionRecord> => {
      if (!this.quizRows.some((q) => q.id === input.quizId)) throw new RepoForeignKeyError("quizId");
      const row: QuestionRecord = { ...input, id: randomUUID() };
      this.questionRows.push(row);
      return clone(row);
    },
    update: async (id: string, patch: Partial<Omit<QuestionRecord, "id" | "quizId">>): Promise<QuestionRecord> => {
      const row = this.questionRows.find((q) => q.id === id);
      if (!row) throw new RepoNotFoundError("question", id);
      Object.assign(row, patch);
      return clone(row);
    },
    remove: async (id: string): Promise<void> => {
      const index = this.questionRows.findIndex((q) => q.id === id);
      if (index === -1) throw new RepoNotFoundError("question", id);
      this.questionRows.splice(index, 1);
      this.answerRows = this.answerRows.filter((a) => a.questionId !== id);
    }
  };

  readonly answers = {
    listByQuiz: async (quizId: string): Promise<AnswerRecord[]> => {
      const ids = new Set(this.questionRows.filter((q) => q.quizId === quizId).map((q) => q.id));
      return this.answerRows.filter((a) => ids.has(a.questionId)).map(clone);
    },
    listByQuestion: async (questionId: string): Promise<AnswerRecord[]> =>
      this.answerRows.filter((a) => a.questionId === questionId).map(clone),
    create: async (input: Omit<AnswerRecord, "id">): Promise<AnswerRecord> => {
      if (!this.questionRows.some((q) => q.id === input.questionId)) throw new RepoForeignKeyError("questionId");
      const row: AnswerRecord = { ...input, id: randomUUID() };
      this.answerRows.push(row);
      return clone(row);
    },
    replaceForQuestion: async (
      questionId: string,
      items: Array<{ answerText: string; isCorrect: boolean; matchKey: string | null }>
    ): Promise<AnswerRecord[]> => {
      if (!this.questionRows.some((q) => q.id === questionId)) throw new RepoForeignKeyError("questionId");
      this.answerRows = this.answerRows.filter((a) => a.questionId !== questionId);
      const rows = items.map((item) => ({ ...item, questionId, id: randomUUID() }));
      this.answerRows.push(...rows);
      return rows.map(clone);
    }
  };

  readonly progress = {
    start: async (userId: string, lessonId: string): Promise<ProgressRecord> => {
      if (!this.userRows.some((u) => u.id === userId)) throw new RepoForeignKeyError("userId");
      if (!this.lessonRows.some((l) => l.id === lessonId)) throw new RepoForeignKeyError("lessonId");
      const existing = this.progressRows.find((p) => p.userId === userId && p.lessonId === lessonId);
      if (existing) return clone(existing);
      const row: ProgressRecord = { id: randomUUID(), userId, lessonId, status: "in_progress", completedAt: null };
      this.progressRows.push(row);
      return clone(row);
    },
    complete: async (userId: string, lessonId: string, at: string): Promise<ProgressRecord> => {
      if (!this.userRows.some((u) => u.id === userId)) throw new RepoForeignKeyError("userId");
      if (!this.lessonRows.some((l) => l.id === lessonId)) throw new RepoForeignKeyError("lessonId");
      const existing = this.progressRows.find((p) => p.userId === userId && p.lessonId === lessonId);
      if (existing) {
        existing.status = "completed";
        existing.completedAt = existing.completedAt ?? at;
        return clone(existing);
      }
      const row: ProgressRecord = { id: randomUUID(), userId, lessonId, status: "completed", completedAt: at };
      this.progressRows.push(row);
      return clone(row);
    },
    listForUser: async (userId: string): Promise<ProgressRecord[]> =>
      this.progressRows.filter((p) => p.userId === userId).map(clone)
  };

  readonly attempts = {
    record: async (input: {
      userId: string;
      quizId: string;
      score: number;
      passed: boolean;
      answersJson: string;
      completedAt: string;
    }): Promise<AttemptRecord> => {
      if (!this.userRows.some((u) => u.id === input.userId)) throw new RepoForeignKeyError("userId");
      if (!this.quizRows.some((q) => q.id === input.quizId)) throw new RepoForeignKeyError("quizId");
      const row: AttemptRecord = { id: randomUUID(), ...input };
      this.attemptRows.push(row);
      return clone(row);
    },
    listForUser: async (userId: string): Promise<AttemptRecord[]> =>
      this.attemptRows
        .filter((a) => a.userId === userId)
        .sort((a, b) => (a.completedAt < b.completedAt ? 1 : -1))
        .map(clone)
  };

  async health(): Promise<HealthSnapshot> {
    return {
      storage: this.kind,
      counts: {
        users: this.userRows.length,
        languages: this.languageRows.length,
        courses: this.courseRows.length,
        modules: this.moduleRows.length,
        lessons: this.lessonRows.length,
        vocabulary: this.vocabularyRows.length,
        quizzes: this.quizRows.length,
        questions: this.questionRows.length,
        progress: this.progressRows.length,
        attempts: this.attemptRows.length
      }
    };
  }

  /** Curricula and accounts used by tests and by the hosted demo. */
  seed(content: SeedContent): this {
    this.languageRows.push(...content.languages.map((l) => ({ ...l })));
    for (const entry of content.courses) {
      if (!this.languageRows.some((l) => l.id === entry.course.languageId)) {
        throw new RepoForeignKeyError("languageId");
      }
      this.courseRows.push({ ...entry.course });
      for (const mod of entry.modules) {
        if (mod.courseId !== entry.course.id) throw new RepoForeignKeyError("courseId");
        this.moduleRows.push({ ...mod });
      }
      for (const item of entry.lessons) {
        if (!this.courseRows.some((c) => c.id === item.lesson.courseId)) throw new RepoForeignKeyError("courseId");
        if (!this.moduleRows.some((m) => m.id === item.lesson.moduleId)) throw new RepoForeignKeyError("moduleId");
        this.lessonRows.push({ ...item.lesson, objectives: [...item.lesson.objectives] });
        for (const v of item.vocabulary) {
          if (v.lessonId !== item.lesson.id) throw new RepoForeignKeyError("lessonId");
          this.vocabularyRows.push({ ...v });
        }
        for (const g of item.grammar) {
          if (g.lessonId !== item.lesson.id) throw new RepoForeignKeyError("lessonId");
          this.grammarRows.push({ ...g, rules: [...g.rules], examples: [...g.examples] });
        }
        if (item.quiz) {
          if (item.quiz.quiz.lessonId !== item.lesson.id) throw new RepoForeignKeyError("lessonId");
          this.quizRows.push({ ...item.quiz.quiz });
          for (const q of item.quiz.questions) {
            if (q.question.quizId !== item.quiz.quiz.id) throw new RepoForeignKeyError("quizId");
            this.questionRows.push({ ...q.question });
            for (const a of q.answers) {
              if (a.questionId !== q.question.id) throw new RepoForeignKeyError("questionId");
              this.answerRows.push({ ...a });
            }
          }
        }
      }
    }
    for (const u of content.users ?? []) {
      this.userRows.push({ ...u, id: randomUUID(), createdAt: new Date().toISOString() });
    }
    return this;
  }
}
