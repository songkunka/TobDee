import { DEFAULT_SYSTEM_CONFIGS } from "@/modules/config/pricing";

export interface AgeEligibilityResult {
  eligible: boolean;
  estimatedAge: number | null;
  minimumAge: number;
  ageVerificationSource: "self_declared";
  isAgeVerifiedByKyc: false;
}

/**
 * Computes MVP 18+ eligibility from self-declared birth year.
 * Strictly marks source as 'self_declared' and NEVER claims e-KYC verification.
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
  const checks: Array<{ key: string; done: boolean }> = [
    { key: "display_alias", done: Boolean(profile.display_alias?.trim()) },
    { key: "gender", done: Boolean(profile.gender?.trim()) },
    {
      key: "location",
      done: Boolean(profile.region?.trim() || profile.province?.trim()),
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
