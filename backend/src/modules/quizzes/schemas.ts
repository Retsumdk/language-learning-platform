import { z } from "zod";

/**
 * One answer to one question. `answerId` is the picked option (choice, true/false, matching);
 * `value` is the typed text (fill in the blank, and a matching answer typed instead of picked).
 * Unknown keys are stripped by zod, so a client that posts `score`, `passed` or `points` has them
 * discarded before the grader ever sees the body.
 */
const submittedAnswerSchema = z.object({
  questionId: z.string().trim().min(1, "Every answer needs a question id").max(128),
  answerId: z.string().trim().min(1).max(128).nullish(),
  value: z.string().max(500).nullish()
});

export const submitQuizSchema = z.object({
  answers: z
    .array(submittedAnswerSchema)
    .max(100, "A quiz has at most 100 questions")
    .default([])
    .refine(
      (answers) => new Set(answers.map((answer) => answer.questionId)).size === answers.length,
      "Send one answer per question"
    )
});

export type SubmitQuizInput = z.infer<typeof submitQuizSchema>;
