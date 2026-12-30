import { evaluateIdentityVerificationReadiness } from "./readiness";
import {
  getUserIdentitySummary,
  type NormalizedIdentityStatus,
  type SupabaseAdminLike,
  type SupabaseServerLike,
  type UserIdentitySummary,
} from "./service";

type EnvSource = Readonly<Record<string, string | undefined>>;

export interface SurveyKycGateResult {
  allowed: boolean;
  enforced: boolean;
  reason: null | "kyc_verification_required";
  kycStatus: NormalizedIdentityStatus;
  isVerifiedByLiveProvider: boolean;
  redirectTo: "/kyc";
}

export interface EvaluateSurveyKycGateInput {
  userId: string;
  /** Optional pre-fetched summary to avoid duplicate DB lookups. */
  summary?: UserIdentitySummary | null;
  supabase?: SupabaseServerLike | null;
  adminClient?: SupabaseAdminLike | null;
  env?: EnvSource;
  now?: Date;
}

/**
 * Returns true when strict KYC verification must be enforced before starting surveys:
 * either a live eKYC provider is enabled (`readiness.enabled === true`) OR
 * `REQUIRE_KYC_FOR_SURVEYS === 'true'` is explicitly set.
 */
export function isSurveyKycGateEnforced(
  env: EnvSource = process.env,
): boolean {
  const readiness = evaluateIdentityVerificationReadiness(env);
  if (readiness.enabled) return true;
  return env.REQUIRE_KYC_FOR_SURVEYS?.trim() === "true";
}

/**
 * Evaluates whether a respondent may start a survey under the Strict KYC Gate.
 * - When enforced (`readiness.enabled === true` or `REQUIRE_KYC_FOR_SURVEYS === 'true'`):
 *   requires `status === 'verified'` AND `isVerifiedByLiveProvider === true` (not expired).
 * - When not enforced (unconfigured local/CI without live KYC credentials):
 *   returns `allowed: true, enforced: false` so local development and existing CI flows continue smoothly.
 */
export async function evaluateSurveyKycGate(
  input: EvaluateSurveyKycGateInput,
): Promise<SurveyKycGateResult> {
  const env = input.env ?? process.env;
  const enforced = isSurveyKycGateEnforced(env);

  if (!enforced) {
    return {
      allowed: true,
      enforced: false,
      reason: null,
      kycStatus: input.summary?.status ?? "unverified",
      isVerifiedByLiveProvider: input.summary?.isVerifiedByLiveProvider ?? false,
      redirectTo: "/kyc",
    };
  }

  const summary =
    input.summary ??
    (await getUserIdentitySummary(input.userId, {
      supabase: input.supabase,
      adminClient: input.adminClient,
      now: input.now,
    }));

  const allowed =
    summary.status === "verified" && summary.isVerifiedByLiveProvider === true;

  return {
    allowed,
    enforced: true,
    reason: allowed ? null : "kyc_verification_required",
    kycStatus: summary.status,
    isVerifiedByLiveProvider: summary.isVerifiedByLiveProvider,
    redirectTo: "/kyc",
  };
}
