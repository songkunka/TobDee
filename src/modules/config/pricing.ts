import { z } from "zod";

export const DEFAULT_SYSTEM_CONFIGS = {
  require_admin_review_all_projects: true,
  default_reward_satang: 2000,
  platform_fee_bps: 3500,
  withdrawal_fee_satang: 500,
  min_withdrawal_satang: 0,
  quota_reservation_minutes: 30,
  quality_review_window_hours: 48,
  appeal_window_hours: 72,
  ai_max_reviews_per_project: 5,
  minimum_respondent_age: 18,
} as const;

export const systemConfigsSchema = z.object({
  require_admin_review_all_projects: z.boolean(),
  default_reward_satang: z.number().int().min(0),
  platform_fee_bps: z.number().int().min(0).max(10_000),
  withdrawal_fee_satang: z.number().int().min(0),
  min_withdrawal_satang: z.number().int().min(0),
  quota_reservation_minutes: z.number().int().min(5).max(180),
  quality_review_window_hours: z.number().int().min(1).max(336),
  appeal_window_hours: z.number().int().min(1).max(720),
  ai_max_reviews_per_project: z.number().int().min(1).max(50),
  minimum_respondent_age: z.number().int().min(18).max(100),
});

export type SystemConfigs = z.infer<typeof systemConfigsSchema>;

export interface ResponseCostBreakdown {
  currency: "THB";
  respondentRewardSatang: number;
  platformFeeBps: number;
  platformFeeSatang: number;
  totalPerResponseSatang: number;
}

/**
 * Calculates per-response cost in integer satang (BIGINT-safe).
 * Architecture v2 Choice A: PLATFORM_FEE is ADDED ON TOP of respondent reward.
 * Example: reward = 2000 satang (20 THB), fee_bps = 3500 (35%)
 *   -> platformFeeSatang = 700 (7 THB)
 *   -> totalPerResponseSatang = 2700 (27 THB)
 *
 * Uses integer half-up rounding to avoid floating-point errors.
 */
export function calculateResponseCostSatang(
  respondentRewardSatang: number,
  platformFeeBps: number,
): ResponseCostBreakdown {
  if (!Number.isInteger(respondentRewardSatang) || respondentRewardSatang < 0) {
    throw new Error("respondentRewardSatang must be a non-negative integer");
  }
  if (!Number.isInteger(platformFeeBps) || platformFeeBps < 0 || platformFeeBps > 10_000) {
    throw new Error("platformFeeBps must be an integer between 0 and 10000");
  }

  const platformFeeSatang = Math.floor(
    (respondentRewardSatang * platformFeeBps + 5_000) / 10_000,
  );
  const totalPerResponseSatang = respondentRewardSatang + platformFeeSatang;

  return {
    currency: "THB",
    respondentRewardSatang,
    platformFeeBps,
    platformFeeSatang,
    totalPerResponseSatang,
  };
}
