export type Role = "student" | "admin";
export type Level = "A1" | "A2" | "B1" | "B2";
export type QuestionType = "multiple_choice" | "true_false" | "fill_blank" | "matching";
export type ProgressStatus = "not_started" | "in_progress" | "completed";

export interface UserRecord {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  passwordHash: string;
  role: Role;
  nativeLanguageId: string | null;
  disabled: boolean;
  createdAt: string;
}
export type User = Omit<UserRecord, "passwordHash">;

export interface LanguageRecord {
  id: string;
  name: string;
  code: string;
  isActive: boolean;
}
export type Language = LanguageRecord;

export interface UserLanguageRecord {
  id: string;
  userId: string;
  languageId: string;
  proficiencyLevel: Level;
  learningGoal: string;
  /** The language the learner is working on now; saving a language makes it the primary one. */
  isPrimary: boolean;
}
export type UserLanguage = UserLanguageRecord;

export interface CourseRecord {
  id: string;
  languageId: string;
  title: string;
  description: string;
  level: Level;
  isPublished: boolean;
}

export interface ModuleRecord {
  id: string;
  courseId: string;
  title: string;
  orderNumber: number;
}

export interface LessonRecord {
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
}

export interface VocabularyRecord {
  id: string;
  lessonId: string;
  word: string;
  translation: string;
  definition: string;
  example: string;
  pronunciationUrl: string | null;
  imageUrl: string | null;
}

export interface GrammarTopicRecord {
  id: string;
  lessonId: string;
  title: string;
  explanation: string;
  rules: string[];
  examples: string[];
}

export interface QuizRecord {
  id: string;
  lessonId: string;
  title: string;
  passingScore: number;
}

export interface QuestionRecord {
  id: string;
  quizId: string;
  questionText: string;
  questionType: QuestionType;
  points: number;
  orderNumber: number;
}

export interface AnswerRecord {
  id: string;
  questionId: string;
  answerText: string;
  isCorrect: boolean;
  matchKey: string | null;
}

export interface ProgressRecord {
  id: string;
  userId: string;
  lessonId: string;
  status: ProgressStatus;
  completedAt: string | null;
}

export interface AttemptRecord {
  id: string;
  userId: string;
  quizId: string;
  score: number;
  passed: boolean;
  answersJson: string;
  completedAt: string;
}

export interface NewUser {
  firstName: string;
  lastName: string;
  email: string;
  passwordHash: string;
  role: Role;
  nativeLanguageId: string | null;
}

export interface HealthSnapshot {
  storage: "memory" | "postgres";
  counts: RepoHealth;
}

export interface RepoHealth {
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
}

/** Everything a route may ask of storage. Both adapters implement it; nothing else touches data. */
export interface Repository {
  readonly kind: "memory" | "postgres";

  readonly users: {
    create(input: NewUser): Promise<UserRecord>;
    findByEmail(email: string): Promise<UserRecord | null>;
    findById(id: string): Promise<UserRecord | null>;
    list(): Promise<UserRecord[]>;
    update(
      id: string,
      patch: Partial<Pick<UserRecord, "firstName" | "lastName" | "role" | "disabled" | "nativeLanguageId" | "passwordHash">>
    ): Promise<UserRecord>;
  };
  readonly languages: {
    list(): Promise<Language[]>;
    listAll(): Promise<Language[]>;
    findById(id: string): Promise<Language | null>;
    findByCode(code: string): Promise<Language | null>;
    create(input: { name: string; code: string; isActive?: boolean }): Promise<Language>;
  };
  readonly userLanguages: {
    listForUser(userId: string): Promise<UserLanguageRecord[]>;
    upsert(input: {
      userId: string;
      languageId: string;
      proficiencyLevel: Level;
      learningGoal: string;
    }): Promise<UserLanguageRecord>;
  };
  readonly courses: {
    list(filter: { languageId?: string; level?: string; publishedOnly: boolean }): Promise<CourseRecord[]>;
    findById(id: string): Promise<CourseRecord | null>;
    create(input: Omit<CourseRecord, "id">): Promise<CourseRecord>;
    update(id: string, patch: Partial<Omit<CourseRecord, "id">>): Promise<CourseRecord>;
  };
  readonly modules: {
    listByCourse(courseId: string): Promise<ModuleRecord[]>;
    findById(id: string): Promise<ModuleRecord | null>;
    create(input: Omit<ModuleRecord, "id">): Promise<ModuleRecord>;
    update(id: string, patch: Partial<Omit<ModuleRecord, "id" | "courseId">>): Promise<ModuleRecord>;
  };
  readonly lessons: {
    listByCourse(courseId: string, publishedOnly: boolean): Promise<LessonRecord[]>;
    findById(id: string): Promise<LessonRecord | null>;
    create(input: Omit<LessonRecord, "id">): Promise<LessonRecord>;
    update(id: string, patch: Partial<Omit<LessonRecord, "id">>): Promise<LessonRecord>;
  };
  readonly vocabulary: {
    listByLesson(lessonId: string): Promise<VocabularyRecord[]>;
    findById(id: string): Promise<VocabularyRecord | null>;
    create(input: Omit<VocabularyRecord, "id">): Promise<VocabularyRecord>;
    update(id: string, patch: Partial<Omit<VocabularyRecord, "id" | "lessonId">>): Promise<VocabularyRecord>;
    remove(id: string): Promise<void>;
  };
  readonly grammar: {
    listByLesson(lessonId: string): Promise<GrammarTopicRecord[]>;
    findById(id: string): Promise<GrammarTopicRecord | null>;
    create(input: Omit<GrammarTopicRecord, "id">): Promise<GrammarTopicRecord>;
    update(id: string, patch: Partial<Omit<GrammarTopicRecord, "id" | "lessonId">>): Promise<GrammarTopicRecord>;
    remove(id: string): Promise<void>;
  };
  readonly quizzes: {
    findByLesson(lessonId: string): Promise<QuizRecord | null>;
    findById(id: string): Promise<QuizRecord | null>;
    create(input: Omit<QuizRecord, "id">): Promise<QuizRecord>;
    update(id: string, patch: Partial<Omit<QuizRecord, "id" | "lessonId">>): Promise<QuizRecord>;
  };
  readonly questions: {
    listByQuiz(quizId: string): Promise<QuestionRecord[]>;
    findById(id: string): Promise<QuestionRecord | null>;
    create(input: Omit<QuestionRecord, "id">): Promise<QuestionRecord>;
    update(id: string, patch: Partial<Omit<QuestionRecord, "id" | "quizId">>): Promise<QuestionRecord>;
    /** Removes the question and its answer key together; an orphaned key would be unreachable and unauditable. */
    remove(id: string): Promise<void>;
  };
  readonly answers: {
    listByQuiz(quizId: string): Promise<AnswerRecord[]>;
    listByQuestion(questionId: string): Promise<AnswerRecord[]>;
    create(input: Omit<AnswerRecord, "id">): Promise<AnswerRecord>;
    /** Swaps the whole key for one question atomically, so a half-written key can never be served. */
    replaceForQuestion(
      questionId: string,
      items: Array<{ answerText: string; isCorrect: boolean; matchKey: string | null }>
    ): Promise<AnswerRecord[]>;
  };
  readonly progress: {
    /** Opens a lesson for the learner. An existing row is returned untouched, so a completed lesson is never downgraded. */
    start(userId: string, lessonId: string): Promise<ProgressRecord>;
    complete(userId: string, lessonId: string, at: string): Promise<ProgressRecord>;
    listForUser(userId: string): Promise<ProgressRecord[]>;
  };
  readonly attempts: {
    record(input: {
      userId: string;
      quizId: string;
      score: number;
      passed: boolean;
      answersJson: string;
      completedAt: string;
    }): Promise<AttemptRecord>;
    listForUser(userId: string): Promise<AttemptRecord[]>;
  };

  health(): Promise<HealthSnapshot>;
}
