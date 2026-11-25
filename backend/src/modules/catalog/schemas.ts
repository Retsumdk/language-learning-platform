import { z } from "zod";

export const LEVELS = ["A1", "A2", "B1", "B2"] as const;
export const LEARNING_GOALS = ["Travel", "Work", "Study", "Conversation", "Culture"] as const;

export type Level = (typeof LEVELS)[number];
export type LearningGoal = (typeof LEARNING_GOALS)[number];

const level = z.enum(LEVELS, {
  errorMap: () => ({ message: `Choose a level: ${LEVELS.join(", ")}` })
});

const goal = z
  .string()
  .trim()
  .transform((value) => LEARNING_GOALS.find((candidate) => candidate.toLowerCase() === value.toLowerCase()) ?? null)
  .refine((value): value is LearningGoal => value !== null, `Choose a goal: ${LEARNING_GOALS.join(", ")}`);

const languageReference = z.string().trim().min(1, "Choose a language").max(64);

/** A learner states the language they are learning, the level they are at and why — the onboarding step. */
export const preferenceSchema = z.object({
  languageId: languageReference,
  proficiencyLevel: level,
  learningGoal: goal
});

export const courseQuerySchema = z.object({
  language: languageReference.optional(),
  level: level.optional()
});

export type PreferenceInput = z.infer<typeof preferenceSchema>;
export type CourseQuery = z.infer<typeof courseQuerySchema>;
