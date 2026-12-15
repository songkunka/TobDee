import { z } from "zod";
import { ALLOWED_RESEARCH_CATEGORIES } from "@/modules/profiles/schemas";

export const ALLOWED_PROJECT_RESEARCHER_TYPES = [
  "individual",
  "student",
  "lecturer",
  "academic_researcher",
  "business",
  "marketing_team",
  "other",
] as const;

export const createProjectSchema = z
  .object({
    title: z.string().trim().min(3).max(200),
    description: z.string().trim().max(2000).default(""),
    objective: z.string().trim().min(5).max(2000),
    category: z.enum(ALLOWED_RESEARCH_CATEGORIES),
    researcher_type: z.enum(ALLOWED_PROJECT_RESEARCHER_TYPES).default("individual"),
    institution_name: z.string().trim().max(200).nullable().optional(),
    advisor_name: z.string().trim().max(200).nullable().optional(),
    allow_multiple_responses: z.boolean().default(false),
    max_responses_per_respondent: z.number().int().min(1).max(20).default(1),
    response_cooldown_hours: z.number().int().min(0).max(8760).nullable().optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (!val.allow_multiple_responses && val.max_responses_per_respondent > 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["max_responses_per_respondent"],
        message: "max_responses_per_respondent must be 1 when allow_multiple_responses is false",
      });
    }
  });

export const updateProjectSchema = z
  .object({
    title: z.string().trim().min(3).max(200).optional(),
    description: z.string().trim().max(2000).optional(),
    objective: z.string().trim().min(5).max(2000).optional(),
    category: z.enum(ALLOWED_RESEARCH_CATEGORIES).optional(),
    researcher_type: z.enum(ALLOWED_PROJECT_RESEARCHER_TYPES).optional(),
    institution_name: z.string().trim().max(200).nullable().optional(),
    advisor_name: z.string().trim().max(200).nullable().optional(),
  })
  .strict();

export const questionOptionInputSchema = z.object({
  label: z.string().trim().min(1).max(200),
  value: z.string().trim().min(1).max(100),
  sort_order: z.number().int().min(0).default(0),
});

export const questionInputSchema = z.object({
  question_type: z.enum([
    "short_text",
    "long_text",
    "single_choice",
    "multiple_choice",
    "rating",
    "number",
    "date",
    "yes_no",
  ]),
  text: z.string().trim().min(1).max(1000),
  description: z.string().trim().max(500).default(""),
  is_required: z.boolean().default(true),
  is_screening: z.boolean().default(false),
  randomize_options: z.boolean().default(false),
  config_json: z.record(z.unknown()).default({}),
  sort_order: z.number().int().min(0).default(0),
  options: z.array(questionOptionInputSchema).max(50).default([]),
});

export const surveyDraftUpdateSchema = z
  .object({
    consent_version: z.string().trim().min(1).max(30).default("1.0"),
    consent_content_snapshot: z.string().trim().max(10000).default(""),
    estimated_minutes: z.number().int().min(1).max(180).default(5),
    reward_satang: z.number().int().min(0).max(500_000).optional(),
    sections: z
      .array(
        z.object({
          title: z.string().trim().min(1).max(200),
          description: z.string().trim().max(1000).default(""),
          sort_order: z.number().int().min(0).default(0),
          questions: z.array(questionInputSchema).max(100).default([]),
        }),
      )
      .min(1)
      .max(20),
  })
  .strict();

export const targetingUpdateSchema = z
  .object({
    criteria_json: z.record(z.unknown()).default({}),
    quotas: z
      .array(
        z.object({
          label: z.string().trim().min(1).max(120),
          criteria_json: z.record(z.unknown()).default({}),
          target_count: z.number().int().min(1).max(100_000),
        }),
      )
      .min(1)
      .max(50),
  })
  .strict();
