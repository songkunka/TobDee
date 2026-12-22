import { z } from "zod";
import {
  EDUCATION_OPTIONS,
  GENDER_OPTIONS,
  INCOME_RANGE_OPTIONS,
  INTEREST_OPTIONS,
  OCCUPATION_OPTIONS,
  PROVINCE_OPTIONS,
  REGION_OPTIONS,
  regionForProvince,
} from "@/modules/profiles/options";

const genderValues = new Set(GENDER_OPTIONS.map((o) => o.value));
const provinceValues = new Set(PROVINCE_OPTIONS.map((o) => o.value));
const regionValues = new Set(REGION_OPTIONS.map((o) => o.value));
const educationValues = new Set(EDUCATION_OPTIONS.map((o) => o.value));
const occupationValues = new Set(OCCUPATION_OPTIONS.map((o) => o.value));
const incomeValues = new Set(INCOME_RANGE_OPTIONS.map((o) => o.value));
const interestValues = new Set(INTEREST_OPTIONS.map((o) => o.value));

function uniqueValidArray(allowed: Set<string>, maxItems: number) {
  return z
    .array(z.string().refine((v) => allowed.has(v)))
    .max(maxItems)
    .transform((items) => Array.from(new Set(items)))
    .optional();
}

export const TARGETING_CRITERIA_KEYS = [
  "gender",
  "genders",
  "province",
  "provinces",
  "regions",
  "age_min",
  "age_max",
  "income_ranges",
  "education_levels",
  "occupations",
  "interests",
] as const;

export const criteriaSchema = z
  .object({
    // Backwards-compatible scalar fields
    gender: z
      .string()
      .refine((v) => genderValues.has(v))
      .optional(),
    province: z
      .string()
      .refine((v) => provinceValues.has(v))
      .optional(),
    // Multi-attribute targeting fields
    genders: uniqueValidArray(genderValues, GENDER_OPTIONS.length),
    provinces: uniqueValidArray(provinceValues, PROVINCE_OPTIONS.length),
    regions: uniqueValidArray(regionValues, REGION_OPTIONS.length),
    age_min: z.number().int().min(18).max(99).optional(),
    age_max: z.number().int().min(18).max(99).optional(),
    income_ranges: uniqueValidArray(incomeValues, INCOME_RANGE_OPTIONS.length),
    education_levels: uniqueValidArray(educationValues, EDUCATION_OPTIONS.length),
    occupations: uniqueValidArray(occupationValues, OCCUPATION_OPTIONS.length),
    interests: uniqueValidArray(interestValues, INTEREST_OPTIONS.length),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (
      val.age_min !== undefined &&
      val.age_max !== undefined &&
      val.age_min > val.age_max
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["age_max"],
        message: "อายุสูงสุดต้องมากกว่าหรือเท่ากับอายุต่ำสุด",
      });
    }
  });

export type TargetCriteria = z.infer<typeof criteriaSchema>;

/**
 * Strips empty arrays / undefined keys so unselected filters serialize as clean `{}`.
 * Preserves legacy single-value `gender` / `province` if passed alone.
 */
export function normalizeTargetCriteria(input: TargetCriteria): TargetCriteria {
  const out: TargetCriteria = {};

  if (input.genders && input.genders.length > 0) {
    out.genders = Array.from(new Set(input.genders));
  } else if (input.gender) {
    out.gender = input.gender;
  }

  if (input.provinces && input.provinces.length > 0) {
    out.provinces = Array.from(new Set(input.provinces));
  } else if (input.province) {
    out.province = input.province;
  }

  if (input.regions && input.regions.length > 0) {
    out.regions = Array.from(new Set(input.regions));
  }
  if (input.age_min !== undefined) {
    out.age_min = input.age_min;
  }
  if (input.age_max !== undefined) {
    out.age_max = input.age_max;
  }
  if (input.income_ranges && input.income_ranges.length > 0) {
    out.income_ranges = Array.from(new Set(input.income_ranges));
  }
  if (input.education_levels && input.education_levels.length > 0) {
    out.education_levels = Array.from(new Set(input.education_levels));
  }
  if (input.occupations && input.occupations.length > 0) {
    out.occupations = Array.from(new Set(input.occupations));
  }
  if (input.interests && input.interests.length > 0) {
    out.interests = Array.from(new Set(input.interests));
  }

  return out;
}

export interface RespondentTargetingProfile {
  birth_year?: number | null;
  gender?: string | null;
  province?: string | null;
  region?: string | null;
  education_level?: string | null;
  occupations?: string[] | null;
  income_range?: string | null;
  interests?: string[] | null;
}

export interface TargetingMatchResult {
  eligible: boolean;
  unmetCriteria: string[];
}

function getBangkokYear(now: Date = new Date()): number {
  const formatted = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
  }).format(now);
  return Number(formatted) || now.getUTCFullYear();
}

/**
 * Evaluates respondent eligibility against multi-attribute survey target criteria.
 * Mirrors the exact matching semantics of `public.sandbox_response` in Postgres.
 */
export function evaluateTargetingMatch(
  profile: RespondentTargetingProfile | null | undefined,
  rawCriteria: TargetCriteria | null | undefined,
  currentYear: number = getBangkokYear(),
): TargetingMatchResult {
  if (!rawCriteria) {
    return { eligible: true, unmetCriteria: [] };
  }

  const unmet: string[] = [];

  // Gender (supports legacy scalar `gender` and array `genders`)
  const allowedGenders =
    rawCriteria.genders && rawCriteria.genders.length > 0
      ? rawCriteria.genders
      : rawCriteria.gender
        ? [rawCriteria.gender]
        : [];
  if (
    allowedGenders.length > 0 &&
    (!profile?.gender || !allowedGenders.includes(profile.gender))
  ) {
    unmet.push("gender");
  }

  // Province (supports legacy scalar `province` and array `provinces`)
  const allowedProvinces =
    rawCriteria.provinces && rawCriteria.provinces.length > 0
      ? rawCriteria.provinces
      : rawCriteria.province
        ? [rawCriteria.province]
        : [];
  if (
    allowedProvinces.length > 0 &&
    (!profile?.province || !allowedProvinces.includes(profile.province))
  ) {
    unmet.push("province");
  }

  // Region (accepts stored region or derived region from province)
  if (rawCriteria.regions && rawCriteria.regions.length > 0) {
    const effectiveRegion =
      profile?.region || regionForProvince(profile?.province);
    if (!effectiveRegion || !rawCriteria.regions.includes(effectiveRegion)) {
      unmet.push("region");
    }
  }

  // Age range
  if (rawCriteria.age_min !== undefined || rawCriteria.age_max !== undefined) {
    const age =
      typeof profile?.birth_year === "number"
        ? currentYear - profile.birth_year
        : null;
    if (
      age === null ||
      (rawCriteria.age_min !== undefined && age < rawCriteria.age_min) ||
      (rawCriteria.age_max !== undefined && age > rawCriteria.age_max)
    ) {
      unmet.push("age");
    }
  }

  // Income range
  if (rawCriteria.income_ranges && rawCriteria.income_ranges.length > 0) {
    if (
      !profile?.income_range ||
      !rawCriteria.income_ranges.includes(profile.income_range)
    ) {
      unmet.push("income");
    }
  }

  // Education level
  if (rawCriteria.education_levels && rawCriteria.education_levels.length > 0) {
    if (
      !profile?.education_level ||
      !rawCriteria.education_levels.includes(profile.education_level)
    ) {
      unmet.push("education");
    }
  }

  // Occupations (array overlap: respondent matches at least 1 targeted occupation)
  if (rawCriteria.occupations && rawCriteria.occupations.length > 0) {
    const userOccupations = Array.isArray(profile?.occupations)
      ? profile.occupations
      : [];
    const hasMatch = rawCriteria.occupations.some((occ) =>
      userOccupations.includes(occ),
    );
    if (!hasMatch) {
      unmet.push("occupation");
    }
  }

  // Interests (array overlap: respondent matches at least 1 targeted interest)
  if (rawCriteria.interests && rawCriteria.interests.length > 0) {
    const userInterests = Array.isArray(profile?.interests)
      ? profile.interests
      : [];
    const hasMatch = rawCriteria.interests.some((interest) =>
      userInterests.includes(interest),
    );
    if (!hasMatch) {
      unmet.push("interest");
    }
  }

  return {
    eligible: unmet.length === 0,
    unmetCriteria: unmet,
  };
}

function labelsFrom(
  values: readonly string[] | undefined,
  options: readonly { value: string; label: string }[],
  limit = 3,
): string | null {
  if (!values || values.length === 0) return null;
  const resolved = values.map(
    (v) => options.find((o) => o.value === v)?.label ?? v,
  );
  if (resolved.length <= limit) return resolved.join(", ");
  return `${resolved.slice(0, limit).join(", ")} และอีก ${resolved.length - limit} รายการ`;
}

/**
 * Produces concise Thai summary chips describing a project's target criteria.
 */
export function summarizeTargetCriteria(
  criteria: TargetCriteria | null | undefined,
): string[] {
  if (!criteria) return [];
  const items: string[] = [];

  if (criteria.age_min !== undefined || criteria.age_max !== undefined) {
    if (criteria.age_min !== undefined && criteria.age_max !== undefined) {
      items.push(`อายุ ${criteria.age_min}–${criteria.age_max} ปี`);
    } else if (criteria.age_min !== undefined) {
      items.push(`อายุ ${criteria.age_min} ปีขึ้นไป`);
    } else if (criteria.age_max !== undefined) {
      items.push(`อายุไม่เกิน ${criteria.age_max} ปี`);
    }
  }

  const genders =
    criteria.genders && criteria.genders.length > 0
      ? criteria.genders
      : criteria.gender
        ? [criteria.gender]
        : [];
  const genderText = labelsFrom(genders, GENDER_OPTIONS, 4);
  if (genderText) items.push(`เพศ: ${genderText}`);

  const regionText = labelsFrom(criteria.regions, REGION_OPTIONS, 3);
  if (regionText) items.push(`ภูมิภาค: ${regionText}`);

  const provinces =
    criteria.provinces && criteria.provinces.length > 0
      ? criteria.provinces
      : criteria.province
        ? [criteria.province]
        : [];
  const provinceText = labelsFrom(provinces, PROVINCE_OPTIONS, 3);
  if (provinceText) items.push(`จังหวัด: ${provinceText}`);

  const educationText = labelsFrom(
    criteria.education_levels,
    EDUCATION_OPTIONS,
    2,
  );
  if (educationText) items.push(`การศึกษา: ${educationText}`);

  const occupationText = labelsFrom(criteria.occupations, OCCUPATION_OPTIONS, 2);
  if (occupationText) items.push(`อาชีพ: ${occupationText}`);

  const incomeText = labelsFrom(criteria.income_ranges, INCOME_RANGE_OPTIONS, 2);
  if (incomeText) items.push(`รายได้: ${incomeText}`);

  const interestText = labelsFrom(criteria.interests, INTEREST_OPTIONS, 2);
  if (interestText) items.push(`ความสนใจ: ${interestText}`);

  return items;
}

export interface TargetCriteriaGroupRow {
  key: string;
  label: string;
  values: string[];
}

function allLabelsFrom(
  values: readonly string[] | undefined,
  options: readonly { value: string; label: string }[],
): string[] {
  if (!values || values.length === 0) return [];
  return values.map((v) => options.find((o) => o.value === v)?.label ?? v);
}

/**
 * Produces structured category-by-category rows (1 category per row with all
 * resolved Thai labels) for readable summary views.
 */
export function summarizeTargetCriteriaGroups(
  criteria: TargetCriteria | null | undefined,
): TargetCriteriaGroupRow[] {
  if (!criteria) return [];
  const rows: TargetCriteriaGroupRow[] = [];

  if (criteria.age_min !== undefined || criteria.age_max !== undefined) {
    const ageLabel =
      criteria.age_min !== undefined && criteria.age_max !== undefined
        ? `${criteria.age_min}–${criteria.age_max} ปี`
        : criteria.age_min !== undefined
          ? `${criteria.age_min} ปีขึ้นไป`
          : `ไม่เกิน ${criteria.age_max} ปี`;
    rows.push({ key: "age", label: "อายุ", values: [ageLabel] });
  }

  const genders =
    criteria.genders && criteria.genders.length > 0
      ? criteria.genders
      : criteria.gender
        ? [criteria.gender]
        : [];
  const genderLabels = allLabelsFrom(genders, GENDER_OPTIONS);
  if (genderLabels.length > 0) {
    rows.push({ key: "gender", label: "เพศ", values: genderLabels });
  }

  const regionLabels = allLabelsFrom(criteria.regions, REGION_OPTIONS);
  if (regionLabels.length > 0) {
    rows.push({ key: "regions", label: "ภูมิภาค", values: regionLabels });
  }

  const provinces =
    criteria.provinces && criteria.provinces.length > 0
      ? criteria.provinces
      : criteria.province
        ? [criteria.province]
        : [];
  const provinceLabels = allLabelsFrom(provinces, PROVINCE_OPTIONS);
  if (provinceLabels.length > 0) {
    rows.push({ key: "provinces", label: "จังหวัด", values: provinceLabels });
  }

  const educationLabels = allLabelsFrom(
    criteria.education_levels,
    EDUCATION_OPTIONS,
  );
  if (educationLabels.length > 0) {
    rows.push({ key: "education", label: "การศึกษา", values: educationLabels });
  }

  const occupationLabels = allLabelsFrom(
    criteria.occupations,
    OCCUPATION_OPTIONS,
  );
  if (occupationLabels.length > 0) {
    rows.push({ key: "occupations", label: "อาชีพ", values: occupationLabels });
  }

  const incomeLabels = allLabelsFrom(
    criteria.income_ranges,
    INCOME_RANGE_OPTIONS,
  );
  if (incomeLabels.length > 0) {
    rows.push({ key: "income", label: "รายได้", values: incomeLabels });
  }

  const interestLabels = allLabelsFrom(criteria.interests, INTEREST_OPTIONS);
  if (interestLabels.length > 0) {
    rows.push({ key: "interests", label: "ความสนใจ", values: interestLabels });
  }

  return rows;
}
