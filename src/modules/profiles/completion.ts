import { DEFAULT_SYSTEM_CONFIGS } from "@/modules/config/pricing";

export interface BirthDateEligibilityResult {
  valid: boolean;
  eligible: boolean;
  age: number | null;
  birthYear: number | null;
  minimumAge: number;
}

/**
 * Validates a Gregorian YYYY-MM-DD date string and computes exact current age.
 */
export function evaluateBirthDateEligibility(
  birthDate: string | null | undefined,
  minimumAge = DEFAULT_SYSTEM_CONFIGS.minimum_respondent_age,
  now = new Date(),
): BirthDateEligibilityResult {
  if (!birthDate || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) {
    return { valid: false, eligible: false, age: null, birthYear: null, minimumAge };
  }
  const [y, m, d] = birthDate.split("-").map(Number);
  const parsed = new Date(Date.UTC(y, m - 1, d));
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getUTCFullYear() !== y ||
    parsed.getUTCMonth() !== m - 1 ||
    parsed.getUTCDate() !== d ||
    y < 1900
  ) {
    return { valid: false, eligible: false, age: null, birthYear: null, minimumAge };
  }

  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Bangkok" })
    .format(now)
    .split("-")
    .map(Number);
  const [ty, tm, td] = today;
  if (y > ty || (y === ty && (m > tm || (m === tm && d > td)))) {
    return { valid: false, eligible: false, age: null, birthYear: null, minimumAge };
  }

  const hasHadBirthday = tm > m || (tm === m && td >= d);
  const age = ty - y - (hasHadBirthday ? 0 : 1);

  return {
    valid: true,
    eligible: age >= minimumAge,
    age,
    birthYear: y,
    minimumAge,
  };
}

const THAI_MONTHS = [
  "มกราคม",
  "กุมภาพันธ์",
  "มีนาคม",
  "เมษายน",
  "พฤษภาคม",
  "มิถุนายน",
  "กรกฎาคม",
  "สิงหาคม",
  "กันยายน",
  "ตุลาคม",
  "พฤศจิกายน",
  "ธันวาคม",
] as const;

export function formatThaiBirthDate(birthDate: string | null | undefined): string | null {
  if (!birthDate || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return null;
  const [y, m, d] = birthDate.split("-").map(Number);
  const monthName = THAI_MONTHS[m - 1];
  if (!monthName || d < 1 || d > 31) return null;
  return `${d} ${monthName} ค.ศ. ${y}`;
}

export const MATCHING_PROFILE_COOLDOWN_MS = 24 * 60 * 60 * 1000;

export interface MatchingProfileCooldown {
  locked: boolean;
  lastUpdatedAt: string | null;
  nextAllowedAt: string | null;
  remainingMs: number;
  remainingLabel: string | null;
  nextAllowedLabel: string | null;
}

export function evaluateMatchingProfileCooldown(
  lastUpdatedAt: string | null | undefined,
  nowMs = Date.now(),
): MatchingProfileCooldown {
  if (!lastUpdatedAt) {
    return {
      locked: false,
      lastUpdatedAt: null,
      nextAllowedAt: null,
      remainingMs: 0,
      remainingLabel: null,
      nextAllowedLabel: null,
    };
  }
  const parsed = Date.parse(lastUpdatedAt);
  if (Number.isNaN(parsed)) {
    return {
      locked: false,
      lastUpdatedAt: null,
      nextAllowedAt: null,
      remainingMs: 0,
      remainingLabel: null,
      nextAllowedLabel: null,
    };
  }

  const nextMs = parsed + MATCHING_PROFILE_COOLDOWN_MS;
  const remainingMs = Math.max(0, nextMs - nowMs);
  if (remainingMs <= 0) {
    return {
      locked: false,
      lastUpdatedAt,
      nextAllowedAt: null,
      remainingMs: 0,
      remainingLabel: null,
      nextAllowedLabel: null,
    };
  }

  const totalMinutes = Math.ceil(remainingMs / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const remainingLabel =
    hours > 0 && minutes > 0
      ? `${hours} ชั่วโมง ${minutes} นาที`
      : hours > 0
        ? `${hours} ชั่วโมง`
        : `${Math.max(1, minutes)} นาที`;

  const nextDate = new Date(nextMs);
  const datePart = nextDate.toLocaleDateString("th-TH", {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Bangkok",
  });
  const timePart = nextDate.toLocaleTimeString("th-TH", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Bangkok",
  });

  return {
    locked: true,
    lastUpdatedAt,
    nextAllowedAt: nextDate.toISOString(),
    remainingMs,
    remainingLabel,
    nextAllowedLabel: `${datePart} เวลา ${timePart} น.`,
  };
}

export interface AgeEligibilityResult {
  eligible: boolean;
  estimatedAge: number | null;
  minimumAge: number;
  ageVerificationSource: "self_declared";
  isAgeVerifiedByKyc: false;
}

/**
 * Computes minimum-age (20 years and older — Thai legal age of majority) eligibility from self-declared birth year.
 * Strictly marks source as 'self_declared' and NEVER claims e-KYC verification.
 * Note: `ageConfirmed18Plus` retains the legacy DB column name (`age_confirmed_18_plus`) for backwards compatibility,
 * while application logic enforces `minimumAge` (20 years and older).
 */
export function evaluateSelfDeclaredAgeEligibility(
  birthYear: number | null | undefined,
  ageConfirmed18Plus: boolean,
  minimumAge = DEFAULT_SYSTEM_CONFIGS.minimum_respondent_age,
  currentYear = new Date().getUTCFullYear(),
): AgeEligibilityResult {
  if (birthYear == null) {
    return {
      eligible: false,
      estimatedAge: null,
      minimumAge,
      ageVerificationSource: "self_declared",
      isAgeVerifiedByKyc: false,
    };
  }

  const estimatedAge = currentYear - birthYear;
  const eligible = ageConfirmed18Plus && estimatedAge >= minimumAge;

  return {
    eligible,
    estimatedAge,
    minimumAge,
    ageVerificationSource: "self_declared",
    isAgeVerifiedByKyc: false,
  };
}

export interface AgeRecordStatus {
  satisfied: boolean;
  source: "birth_date" | "birth_year" | "none";
  age: number | null;
  birthYear: number | null;
}

/**
 * Unified age eligibility check across full `birth_date` and legacy `birth_year`.
 * Legacy `birth_year` with confirmed age 20 and older eligibility is sufficient for matching and
 * does not require collecting day/month unnecessarily.
 */
export function evaluateAgeRecordStatus({
  birthDate,
  birthYear,
  ageConfirmed18Plus,
  now = new Date(),
}: {
  birthDate?: string | null;
  birthYear?: number | null;
  ageConfirmed18Plus?: boolean | null;
  now?: Date;
}): AgeRecordStatus {
  if (birthDate) {
    const check = evaluateBirthDateEligibility(
      birthDate,
      DEFAULT_SYSTEM_CONFIGS.minimum_respondent_age,
      now,
    );
    if (check.valid) {
      if (check.eligible) {
        return {
          satisfied: true,
          source: "birth_date",
          age: check.age,
          birthYear: check.birthYear,
        };
      }
      return {
        satisfied: false,
        source: "none",
        age: check.age,
        birthYear: check.birthYear,
      };
    }
  }

  if (birthYear != null) {
    const legacy = evaluateSelfDeclaredAgeEligibility(
      birthYear,
      Boolean(ageConfirmed18Plus),
      DEFAULT_SYSTEM_CONFIGS.minimum_respondent_age,
      now.getUTCFullYear(),
    );
    if (legacy.eligible) {
      return {
        satisfied: true,
        source: "birth_year",
        age: legacy.estimatedAge,
        birthYear,
      };
    }
  }

  return {
    satisfied: false,
    source: "none",
    age: null,
    birthYear: birthYear ?? null,
  };
}

export interface ProfileCompletionSummary {
  completedSteps: number;
  totalSteps: number;
  percent: number;
  missingOptionalSections: string[];
  /**
   * Required eligibility is always reported separately from optional profile completeness
   * (per Design Brief Section 9).
   */
  isAgeEligibilityDeclared: boolean;
  isIdentityVerified: false;
}

export interface RespondentCompletionInput {
  display_alias?: string | null;
  age_confirmed_18_plus?: boolean;
  gender?: string | null;
  region?: string | null;
  province?: string | null;
  education_level?: string | null;
  occupations?: string[];
  income_range?: string | null;
  interests?: string[];
}

export function calculateRespondentCompletion(
  profile: RespondentCompletionInput,
): ProfileCompletionSummary {
  // Display name/alias is an account setting edited directly on /profile,
  // not a demographic survey-matching attribute.
  const checks: Array<{ key: string; done: boolean }> = [
    { key: "gender", done: Boolean(profile.gender?.trim()) },
    {
      key: "location",
      done: Boolean(profile.province?.trim() || profile.region?.trim()),
    },
    { key: "education", done: Boolean(profile.education_level?.trim()) },
    {
      key: "occupation",
      done: Array.isArray(profile.occupations) && profile.occupations.length > 0,
    },
    { key: "income_range", done: Boolean(profile.income_range?.trim()) },
    {
      key: "interests",
      done: Array.isArray(profile.interests) && profile.interests.length > 0,
    },
  ];

  const completedSteps = checks.filter((c) => c.done).length;
  const totalSteps = checks.length;

  return {
    completedSteps,
    totalSteps,
    percent: Math.round((completedSteps / totalSteps) * 100),
    missingOptionalSections: checks.filter((c) => !c.done).map((c) => c.key),
    isAgeEligibilityDeclared: Boolean(profile.age_confirmed_18_plus),
    isIdentityVerified: false,
  };
}

export interface ResearcherCompletionSummary {
  completedSteps: number;
  totalSteps: number;
  percent: number;
  missingSections: string[];
  isInstitutionVerified: false;
  isEthicsApproved: false;
}

export interface ResearcherCompletionInput {
  display_name?: string | null;
  researcher_type?: string | null;
  institution_name?: string | null;
  research_categories?: string[];
  bio?: string | null;
}

export function calculateResearcherCompletion(
  profile: ResearcherCompletionInput,
): ResearcherCompletionSummary {
  const checks: Array<{ key: string; done: boolean }> = [
    { key: "display_name", done: Boolean(profile.display_name?.trim()) },
    { key: "researcher_type", done: Boolean(profile.researcher_type?.trim()) },
    {
      key: "institution_name",
      done: Boolean(profile.institution_name?.trim()),
    },
    {
      key: "research_categories",
      done:
        Array.isArray(profile.research_categories) &&
        profile.research_categories.length > 0,
    },
    { key: "bio", done: Boolean(profile.bio?.trim()) },
  ];

  const completedSteps = checks.filter((c) => c.done).length;
  const totalSteps = checks.length;

  return {
    completedSteps,
    totalSteps,
    percent: Math.round((completedSteps / totalSteps) * 100),
    missingSections: checks.filter((c) => !c.done).map((c) => c.key),
    isInstitutionVerified: false,
    isEthicsApproved: false,
  };
}
