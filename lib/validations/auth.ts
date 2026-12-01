import { z } from "zod";

export const emailSchema = z.string().trim().toLowerCase().email("Enter a valid email address").max(254);
export const passwordSchema = z.string().min(8, "Password must be at least 8 characters").max(72, "Password is too long")
  .regex(/[A-Za-z]/, "Password must contain a letter").regex(/[0-9]/, "Password must contain a number");

export const signUpSchema = z.object({
  full_name: z.string().trim().min(2, "Enter your full name").max(100),
  email: emailSchema,
  password: passwordSchema,
});
export const signInSchema = z.object({ email: emailSchema, password: z.string().min(1, "Enter your password") });
export const profileSchema = z.object({
  full_name: z.string().trim().min(2, "Enter your full name").max(100),
  phone: z.string().trim().regex(/^[0-9+() -]{7,20}$/, "Enter a valid phone number").or(z.literal("")),
});
export const organizerRequestSchema = z.object({
  org_name: z.string().trim().min(2, "Organization name is required").max(100),
  bio: z.string().trim().max(1000).optional(),
  website: z.string().trim().url("Enter a valid URL starting with http(s)://").regex(/^https?:\/\//i, "Enter a valid URL starting with http(s)://").or(z.literal("")).optional(),
});
export type SignUpInput = z.infer<typeof signUpSchema>;
