import { z } from "zod";

export const DEFAULT_SYSTEM_CONFIGS = {
  require_admin_review_all_projects: true,
  service_fee_charging_enabled: false,
  withdrawal_payout_mode: "disabled",
  default_reward_satang: 2000,
  platform_fee_bps: 3500,
  withdrawal_fee_satang: 500,
  min_withdrawal_satang: 0,
  quota_reservation_minutes: 30,
  quality_review_window_hours: 48,
  appeal_window_hours: 72,
  ai_max_reviews_per_project: 5,
  minimum_respondent_age: 20,
} as const;

export const systemConfigsSchema = z.object({
  require_admin_review_all_projects: z.boolean(),
  service_fee_charging_enabled: z.boolean().default(false),
  withdrawal_payout_mode: z
    .enum(["disabled", "manual", "batch", "instant"])
    .default("disabled"),
  default_reward_satang: z.number().int().min(0),
  platform_fee_bps: z.number().int().min(0).max(10_000),
  withdrawal_fee_satang: z.number().int().min(0),
  min_withdrawal_satang: z.number().int().min(0),
  quota_reservation_minutes: z.number().int().min(5).max(180),
  quality_review_window_hours: z.number().int().min(1).max(336),
  appeal_window_hours: z.number().int().min(1).max(720),
  ai_max_reviews_per_project: z.number().int().min(1).max(50),
  minimum_respondent_age: z.number().int().min(20).max(100),
});

export type SystemConfigs = z.infer<typeof systemConfigsSchema>;

export type CollectorFeeMode = "none" | "percentage" | "flat_per_response" | "hybrid";

export interface ServiceFeePolicy {
  /** Must remain false until the platform operator decides rates and enables live charging. */
  chargingEnabled: boolean;
  collectorFeeMode: CollectorFeeMode;
  platformFeeBps: number;
  platformFeeFlatPerResponseSatang: number;
  paymentProcessingFeeBps: number;
  paymentProcessingFeeFlatSatang: number;
  /** VAT applies only to platform service fee (never to pass-through respondent reward pool). */
  vatBps: number;
  withdrawalFeeSatang: number;
}

export const DEFAULT_SERVICE_FEE_POLICY: Readonly<ServiceFeePolicy> = {
  chargingEnabled: false,
  collectorFeeMode: "none",
  platformFeeBps: 0,
  platformFeeFlatPerResponseSatang: 0,
  paymentProcessingFeeBps: 0,
  paymentProcessingFeeFlatSatang: 0,
  vatBps: 0,
  withdrawalFeeSatang: 0,
};

export interface ResponseCostBreakdown {
  currency: "THB";
  respondentRewardSatang: number;
  platformFeeBps: number;
  platformFeeSatang: number;
  totalPerResponseSatang: number;
}

export interface ProjectPricingBreakdown {
  currency: "THB";
  chargingEnabled: boolean;
  quotaTarget: number;
  respondentRewardPerResponseSatang: number;
  totalRespondentRewardSatang: number;
  platformFeeBps: number;
  platformFeePerResponseSatang: number;
  totalPlatformFeeSatang: number;
  paymentProcessingFeeSatang: number;
  vatOnServiceFeeSatang: number;
  collectorTotalPerResponseSatang: number;
  collectorNetTotalSatang: number;
  /** In the collector-separate model, respondents keep 100% of the stated reward. */
  respondentNetPerResponseSatang: number;
  withdrawalFeeSatang: number;
}

function mulBpsHalfUp(amountSatang: number, bps: number): number {
  return Math.floor((amountSatang * bps + 5_000) / 10_000);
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

  const platformFeeSatang = mulBpsHalfUp(respondentRewardSatang, platformFeeBps);
  const totalPerResponseSatang = respondentRewardSatang + platformFeeSatang;

  return {
    currency: "THB",
    respondentRewardSatang,
    platformFeeBps,
    platformFeeSatang,
    totalPerResponseSatang,
  };
}

/**
 * Full project pricing breakdown separating the respondent reward budget from
 * the collector-paid service fee, optional payment processing fee, and VAT on service fee.
 * When `chargingEnabled` is false (default prior to operator rate decision),
 * all service/payment/VAT/withdrawal fee line items evaluate to 0 satang.
 */
export function calculateProjectPricingBreakdown(input: {
  respondentRewardSatang: number;
  quotaTarget: number;
  policy?: Partial<ServiceFeePolicy>;
}): ProjectPricingBreakdown {
  const { respondentRewardSatang, quotaTarget } = input;
  if (!Number.isInteger(respondentRewardSatang) || respondentRewardSatang < 0) {
    throw new Error("respondentRewardSatang must be a non-negative integer");
  }
  if (!Number.isInteger(quotaTarget) || quotaTarget < 0) {
    throw new Error("quotaTarget must be a non-negative integer");
  }

  const policy: ServiceFeePolicy = {
    ...DEFAULT_SERVICE_FEE_POLICY,
    ...(input.policy ?? {}),
  };

  const active = policy.chargingEnabled;
  const effectiveBps = active ? policy.platformFeeBps : 0;
  const effectiveFlatPerResponse = active ? policy.platformFeeFlatPerResponseSatang : 0;
  const effectiveWithdrawalFee = active ? policy.withdrawalFeeSatang : 0;

  if (!Number.isInteger(effectiveBps) || effectiveBps < 0 || effectiveBps > 10_000) {
    throw new Error("platformFeeBps must be an integer between 0 and 10000");
  }
  if (!Number.isInteger(effectiveFlatPerResponse) || effectiveFlatPerResponse < 0) {
    throw new Error("platformFeeFlatPerResponseSatang must be a non-negative integer");
  }

  let platformFeePerResponseSatang = 0;
  if (active) {
    if (policy.collectorFeeMode === "percentage") {
      platformFeePerResponseSatang = mulBpsHalfUp(respondentRewardSatang, effectiveBps);
    } else if (policy.collectorFeeMode === "flat_per_response") {
      platformFeePerResponseSatang = effectiveFlatPerResponse;
    } else if (policy.collectorFeeMode === "hybrid") {
      platformFeePerResponseSatang =
        mulBpsHalfUp(respondentRewardSatang, effectiveBps) + effectiveFlatPerResponse;
    }
  }

  const totalRespondentRewardSatang = respondentRewardSatang * quotaTarget;
  const totalPlatformFeeSatang = platformFeePerResponseSatang * quotaTarget;
  const subtotalBeforeGatewayAndVat = totalRespondentRewardSatang + totalPlatformFeeSatang;

  const paymentProcessingFeeSatang =
    active && quotaTarget > 0
      ? mulBpsHalfUp(subtotalBeforeGatewayAndVat, policy.paymentProcessingFeeBps) +
        policy.paymentProcessingFeeFlatSatang
      : 0;

  const vatOnServiceFeeSatang =
    active && totalPlatformFeeSatang > 0
      ? mulBpsHalfUp(totalPlatformFeeSatang, policy.vatBps)
      : 0;

  const collectorTotalPerResponseSatang =
    respondentRewardSatang + platformFeePerResponseSatang;
  const collectorNetTotalSatang =
    subtotalBeforeGatewayAndVat + paymentProcessingFeeSatang + vatOnServiceFeeSatang;

  return {
    currency: "THB",
    chargingEnabled: active,
    quotaTarget,
    respondentRewardPerResponseSatang: respondentRewardSatang,
    totalRespondentRewardSatang,
    platformFeeBps: effectiveBps,
    platformFeePerResponseSatang,
    totalPlatformFeeSatang,
    paymentProcessingFeeSatang,
    vatOnServiceFeeSatang,
    collectorTotalPerResponseSatang,
    collectorNetTotalSatang,
    respondentNetPerResponseSatang: respondentRewardSatang,
    withdrawalFeeSatang: effectiveWithdrawalFee,
  };
}

export interface FeeModelComparisonEntry {
  model: "collector_separate_fee" | "respondent_withdrawal_fee" | "reward_deduction";
  collectorTotalSatang: number;
  respondentNetPerResponseSatang: number;
  respondentTotalNetSatang: number;
  respondentEffectiveKeepPct: number;
  platformGrossRevenueSatang: number;
  estimatedDirectPaymentCostSatang: number;
  platformNetContributionSatang: number;
}

/**
 * Compares the three fee models against real direct payment/payout unit costs
 * (all values in integer satang) to support transparent pricing decisions.
 */
export function compareFeeModels(input: {
  respondentRewardSatang: number;
  quotaTarget: number;
  collectorServiceFeeBps: number;
  withdrawalFeeSatang: number;
  withdrawalsPerCohort: number;
  rewardDeductionBps: number;
  topupGatewayFeeBps: number;
  topupGatewayFlatSatang: number;
  payoutCostPerTransferSatang: number;
}): {
  collectorSeparateFee: FeeModelComparisonEntry;
  respondentWithdrawalFee: FeeModelComparisonEntry;
  rewardDeduction: FeeModelComparisonEntry;
} {
  const grossRewardPool = input.respondentRewardSatang * input.quotaTarget;
  const payoutDirectCost = input.payoutCostPerTransferSatang * input.withdrawalsPerCohort;

  // Model A: Collector separate fee (respondent keeps 100% of reward)
  const sepFeePerResp = mulBpsHalfUp(input.respondentRewardSatang, input.collectorServiceFeeBps);
  const sepPlatformRev = sepFeePerResp * input.quotaTarget;
  const sepCollectorTotal = grossRewardPool + sepPlatformRev;
  const sepTopupCost =
    mulBpsHalfUp(sepCollectorTotal, input.topupGatewayFeeBps) + input.topupGatewayFlatSatang;
  const sepDirectCost = sepTopupCost + payoutDirectCost;

  // Model B: Respondent withdrawal fee (collector pays reward pool only)
  const wdPlatformRev = input.withdrawalFeeSatang * input.withdrawalsPerCohort;
  const wdRespondentTotalNet = Math.max(0, grossRewardPool - wdPlatformRev);
  const wdRespondentNetPerResp =
    input.quotaTarget > 0 ? Math.floor(wdRespondentTotalNet / input.quotaTarget) : 0;
  const wdTopupCost =
    mulBpsHalfUp(grossRewardPool, input.topupGatewayFeeBps) + input.topupGatewayFlatSatang;
  const wdDirectCost = wdTopupCost + payoutDirectCost;

  // Model C: Reward deduction (collector pays reward pool, platform cuts from reward)
  const dedPerResp = mulBpsHalfUp(input.respondentRewardSatang, input.rewardDeductionBps);
  const dedPlatformRev = dedPerResp * input.quotaTarget;
  const dedRespondentNetPerResp = Math.max(0, input.respondentRewardSatang - dedPerResp);
  const dedRespondentTotalNet = dedRespondentNetPerResp * input.quotaTarget;
  const dedTopupCost =
    mulBpsHalfUp(grossRewardPool, input.topupGatewayFeeBps) + input.topupGatewayFlatSatang;
  const dedDirectCost = dedTopupCost + payoutDirectCost;

  const keepPct = (netTotal: number) =>
    grossRewardPool > 0 ? Math.round((netTotal / grossRewardPool) * 10000) / 100 : 100;

  return {
    collectorSeparateFee: {
      model: "collector_separate_fee",
      collectorTotalSatang: sepCollectorTotal,
      respondentNetPerResponseSatang: input.respondentRewardSatang,
      respondentTotalNetSatang: grossRewardPool,
      respondentEffectiveKeepPct: keepPct(grossRewardPool),
      platformGrossRevenueSatang: sepPlatformRev,
      estimatedDirectPaymentCostSatang: sepDirectCost,
      platformNetContributionSatang: sepPlatformRev - sepDirectCost,
    },
    respondentWithdrawalFee: {
      model: "respondent_withdrawal_fee",
      collectorTotalSatang: grossRewardPool,
      respondentNetPerResponseSatang: wdRespondentNetPerResp,
      respondentTotalNetSatang: wdRespondentTotalNet,
      respondentEffectiveKeepPct: keepPct(wdRespondentTotalNet),
      platformGrossRevenueSatang: wdPlatformRev,
      estimatedDirectPaymentCostSatang: wdDirectCost,
      platformNetContributionSatang: wdPlatformRev - wdDirectCost,
    },
    rewardDeduction: {
      model: "reward_deduction",
      collectorTotalSatang: grossRewardPool,
      respondentNetPerResponseSatang: dedRespondentNetPerResp,
      respondentTotalNetSatang: dedRespondentTotalNet,
      respondentEffectiveKeepPct: keepPct(dedRespondentTotalNet),
      platformGrossRevenueSatang: dedPlatformRev,
      estimatedDirectPaymentCostSatang: dedDirectCost,
      platformNetContributionSatang: dedPlatformRev - dedDirectCost,
    },
  };
}
