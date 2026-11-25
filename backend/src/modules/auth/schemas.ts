import { z } from "zod";

const name = z.string().trim().min(1, "Required").max(60, "Use 60 characters or fewer");
const email = z.string().trim().toLowerCase().email("Enter a valid email address").max(254);
const languageId = z.string().trim().min(1).max(64);

export const registerSchema = z.object({
  firstName: name,
  lastName: name,
  email,
  password: z
    .string()
    .min(8, "Use at least 8 characters")
    .max(72, "Use 72 characters or fewer")
    .regex(/[A-Za-z]/, "Include at least one letter")
    .regex(/[0-9]/, "Include at least one number"),
  nativeLanguageId: languageId.optional()
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Enter your password").max(200)
});

export const profileSchema = z
  .object({
    firstName: name.optional(),
    lastName: name.optional(),
    nativeLanguageId: languageId.nullable().optional()
  })
  .refine((value) => Object.keys(value).length > 0, "Nothing to update");

export const passwordSchema = z.object({
  currentPassword: z.string().min(1, "Enter your current password").max(200),
  newPassword: z
    .string()
    .min(8, "Use at least 8 characters")
    .max(72, "Use 72 characters or fewer")
    .regex(/[A-Za-z]/, "Include at least one letter")
    .regex(/[0-9]/, "Include at least one number")
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ProfileInput = z.infer<typeof profileSchema>;
export type PasswordInput = z.infer<typeof passwordSchema>;
