import { z } from "zod";

/** A lesson reference. The learner is always the session's user, never the body's. */
export const lessonRefSchema = z.object({
  lessonId: z.string().trim().min(1, "Choose a lesson").max(128)
});

export type LessonRefInput = z.infer<typeof lessonRefSchema>;
