import { z } from "zod";

export const ONBOARDING_STEPS = [
  "welcome",
  "age",
  "gender",
  "location",
  "education",
  "occupation",
  "income",
  "interests",
  "review",
  "complete",
] as const;

export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

export const RESEARCHER_TYPES = [
  "student",
  "lecturer",
  "academic_researcher",
  "business",
  "marketing_team",
  "other",
] as const;

export const ALLOWED_RESEARCH_CATEGORIES = [
  "general_low_risk",
  "academic_research",
  "consumer_behavior",
  "market_research",
  "customer_satisfaction",
] as const;

const currentYear = new Date().getUTCFullYear();

/**
 * Schema for PATCH /api/v1/respondent/profile.
 * Strict object prevents clients from spoofing server-owned fields such as
 * `age_verification_source`, `pseudonym_id`, `user_id`, or `profile_source`.
 */
export const respondentProfilePatchSchema = z
  .object({
    display_alias: z.string().trim().min(1).max(60).optional(),
    onboarding_step: z.enum(ONBOARDING_STEPS).optional(),
    onboarding_completed: z.boolean().optional(),
    birth_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable()
      .optional(),
    birth_year: z.number().int().min(1900).max(currentYear).nullable().optional(),
    age_confirmed_18_plus: z.boolean().optional(),
    gender: z.string().trim().max(40).nullable().optional(),
    marital_status: z.string().trim().max(40).nullable().optional(),
    region: z.string().trim().max(60).nullable().optional(),
    province: z.string().trim().max(60).nullable().optional(),
    residence_type: z.string().trim().max(40).nullable().optional(),
    household_size: z.string().trim().max(40).nullable().optional(),
    education_level: z.string().trim().max(60).nullable().optional(),
    occupations: z.array(z.string().trim().min(1).max(50)).max(5).optional(),
    income_range: z.string().trim().max(60).nullable().optional(),
    interests: z.array(z.string().trim().min(1).max(50)).max(20).optional(),
  })
  .strict();

export type RespondentProfilePatch = z.infer<typeof respondentProfilePatchSchema>;

/**
 * Schema for PATCH /api/v1/researcher/profile.
 * Strict object prevents clients from spoofing `institution_verification_status`.
 */
export const researcherProfilePatchSchema = z
  .object({
    display_name: z.string().trim().min(1).max(100).optional(),
    researcher_type: z.enum(RESEARCHER_TYPES).optional(),
    institution_name: z.string().trim().max(150).nullable().optional(),
    research_categories: z
      .array(z.enum(ALLOWED_RESEARCH_CATEGORIES))
      .max(ALLOWED_RESEARCH_CATEGORIES.length)
      .optional(),
    bio: z.string().trim().max(500).nullable().optional(),
  })
  .strict();

export type ResearcherProfilePatch = z.infer<typeof researcherProfilePatchSchema>;

export const identitySessionCreateSchema = z
  .object({
    callbackUrl: z.string().url().max(500),
  })
  .strict();

export const erasureRequestCreateSchema = z
  .object({
    notes: z.string().trim().max(500).optional(),
  })
  .strict();
