import { z } from "zod";

export const LEVELS = ["A1", "A2", "B1", "B2"] as const;
export const QUESTION_TYPES = ["multiple_choice", "true_false", "fill_blank", "matching"] as const;

const title = z.string().trim().min(3, "Use at least 3 characters").max(120, "Keep it under 120 characters");
const body = z.string().trim().max(20000, "Keep it under 20,000 characters");
const shortText = z.string().trim().max(500, "Keep it under 500 characters");
const id = z.string().trim().min(1).max(64);
const position = z.number().int().min(1, "Positions start at 1").max(999);

const optionalText = (max = 2000) => z.string().trim().max(max).optional();

export const courseCreateSchema = z.object({
  languageId: id,
  title,
  description: z.string().trim().max(2000).optional(),
  level: z.enum(LEVELS, { errorMap: () => ({ message: `Choose a level: ${LEVELS.join(", ")}` }) }),
  isPublished: z.boolean().optional()
});

export const courseUpdateSchema = z
  .object({
    title: title.optional(),
    description: z.string().trim().max(2000).optional(),
    level: z.enum(LEVELS).optional(),
    isPublished: z.boolean().optional()
  })
  .refine((value) => Object.keys(value).length > 0, "Change at least one field");

export const moduleCreateSchema = z.object({
  title,
  orderNumber: position.optional()
});

export const moduleUpdateSchema = z
  .object({
    title: title.optional(),
    orderNumber: position.optional()
  })
  .refine((value) => Object.keys(value).length > 0, "Change at least one field");

export const lessonCreateSchema = z.object({
  moduleId: id,
  title,
  description: z.string().trim().max(2000).optional(),
  objectives: z.array(z.string().trim().min(1).max(200)).max(12, "Twelve objectives is the limit").optional(),
  content: body.optional(),
  completionCriteria: shortText.optional(),
  orderNumber: position.optional(),
  isPublished: z.boolean().optional()
});

export const lessonUpdateSchema = z
  .object({
    moduleId: id.optional(),
    title: title.optional(),
    description: z.string().trim().max(2000).optional(),
    objectives: z.array(z.string().trim().min(1).max(200)).max(12).optional(),
    content: body.optional(),
    completionCriteria: shortText.optional(),
    orderNumber: position.optional(),
    isPublished: z.boolean().optional()
  })
  .refine((value) => Object.keys(value).length > 0, "Change at least one field");

export const vocabularyCreateSchema = z.object({
  word: z.string().trim().min(1, "Add the word").max(120),
  translation: z.string().trim().min(1, "Add the translation").max(200),
  definition: optionalText(600),
  example: optionalText(600),
  pronunciationUrl: z.string().trim().url("Use a full URL").max(500).nullish(),
  imageUrl: z.string().trim().url("Use a full URL").max(500).nullish()
});

export const vocabularyUpdateSchema = z
  .object({
    word: z.string().trim().min(1).max(120).optional(),
    translation: z.string().trim().min(1).max(200).optional(),
    definition: z.string().trim().max(600).optional(),
    example: z.string().trim().max(600).optional(),
    pronunciationUrl: z.string().trim().url("Use a full URL").max(500).nullish(),
    imageUrl: z.string().trim().url("Use a full URL").max(500).nullish()
  })
  .refine((value) => Object.keys(value).length > 0, "Change at least one field");

export const grammarCreateSchema = z.object({
  title,
  explanation: z.string().trim().min(3, "Explain the rule").max(4000),
  rules: z.array(z.string().trim().min(1).max(300)).max(12).optional(),
  examples: z.array(z.string().trim().min(1).max(300)).max(12).optional()
});

export const grammarUpdateSchema = z
  .object({
    title: title.optional(),
    explanation: z.string().trim().min(3).max(4000).optional(),
    rules: z.array(z.string().trim().min(1).max(300)).max(12).optional(),
    examples: z.array(z.string().trim().min(1).max(300)).max(12).optional()
  })
  .refine((value) => Object.keys(value).length > 0, "Change at least one field");

export const quizCreateSchema = z.object({
  title,
  passingScore: z.number().int().min(1, "A pass mark is at least 1").max(100, "A pass mark is at most 100").optional()
});

export const quizUpdateSchema = z
  .object({
    title: title.optional(),
    passingScore: z.number().int().min(1).max(100).optional()
  })
  .refine((value) => Object.keys(value).length > 0, "Change at least one field");

const answerSchema = z.object({
  answerText: z.string().trim().min(1, "Add the option text").max(300),
  isCorrect: z.boolean(),
  matchKey: z.string().trim().max(300).nullish()
});

/**
 * A question and its answer key are written together, because a question without a key cannot be
 * marked and a key without a question is unreachable. The rules below are the ones the marker
 * relies on: exactly one right option where the learner picks one, at least one right option where
 * they type, and a pair key on every row where they match.
 */
export const questionSchema = z
  .object({
    questionText: z.string().trim().min(3, "Write the question").max(500),
    questionType: z.enum(QUESTION_TYPES, { errorMap: () => ({ message: `Choose a type: ${QUESTION_TYPES.join(", ")}` }) }),
    points: z.number().int().min(1).max(100).optional(),
    orderNumber: position.optional(),
    answers: z.array(answerSchema).min(1, "Add at least one answer").max(8, "Eight answers is the limit")
  })
  .superRefine((question, ctx) => {
    const correct = question.answers.filter((answer) => answer.isCorrect);
    if (question.questionType === "multiple_choice" || question.questionType === "true_false") {
      const expected = question.questionType === "true_false" ? 2 : 2;
      if (question.answers.length < expected) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["answers"],
          message: `A ${question.questionType.replace("_", " ")} question needs at least ${expected} options`
        });
      }
      if (correct.length !== 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["answers"],
          message: "Mark exactly one option correct"
        });
      }
      if (question.answers.some((answer) => answer.matchKey)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["answers"], message: "A pair key belongs to a matching question only" });
      }
      return;
    }
    if (question.questionType === "fill_blank") {
      if (correct.length === 0) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["answers"], message: "Mark at least one accepted answer correct" });
      }
      return;
    }
    if (question.answers.length < 2) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["answers"], message: "A matching question needs at least two pairs" });
    }
    if (question.answers.some((answer) => !answer.matchKey)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["answers"], message: "Every pair needs what it matches" });
    }
    if (correct.length === 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["answers"], message: "Mark the pair that matches" });
    }
  });

export const userUpdateSchema = z
  .object({
    role: z.enum(["student", "admin"]).optional(),
    disabled: z.boolean().optional()
  })
  .refine((value) => Object.keys(value).length > 0, "Change at least one field");

export type CourseCreate = z.infer<typeof courseCreateSchema>;
export type CourseUpdate = z.infer<typeof courseUpdateSchema>;
export type ModuleCreate = z.infer<typeof moduleCreateSchema>;
export type ModuleUpdate = z.infer<typeof moduleUpdateSchema>;
export type LessonCreate = z.infer<typeof lessonCreateSchema>;
export type LessonUpdate = z.infer<typeof lessonUpdateSchema>;
export type VocabularyCreate = z.infer<typeof vocabularyCreateSchema>;
export type VocabularyUpdate = z.infer<typeof vocabularyUpdateSchema>;
export type GrammarCreate = z.infer<typeof grammarCreateSchema>;
export type GrammarUpdate = z.infer<typeof grammarUpdateSchema>;
export type QuizCreate = z.infer<typeof quizCreateSchema>;
export type QuizUpdate = z.infer<typeof quizUpdateSchema>;
export type QuestionInput = z.infer<typeof questionSchema>;
export type UserUpdate = z.infer<typeof userUpdateSchema>;
