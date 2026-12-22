import type { FlagReasonCode } from "@/modules/quality/lifecycle";

export interface QualityCheckQuestion {
  id: string;
  question_type: string;
  is_screening: boolean;
  config_json?: Record<string, unknown> | null;
  options: Array<{ id: string; value: string }>;
}

export interface AutoQualityFlag {
  reasonCode: FlagReasonCode;
  severity: "medium" | "high";
  details: Record<string, unknown>;
}

export interface AutomatedQualityResult {
  qualityScore: number;
  flags: AutoQualityFlag[];
}

/**
 * Extracts stable option `value` keys configured as expected answers on an
 * attention/screening check question.
 */
export function extractExpectedOptionValues(
  configJson: Record<string, unknown> | null | undefined,
): string[] {
  if (!configJson || typeof configJson !== "object") return [];
  const raw = configJson.expected_option_values;
  if (!Array.isArray(raw)) return [];
  return Array.from(
    new Set(
      raw.filter((item): item is string => typeof item === "string" && item.trim().length > 0),
    ),
  );
}

/**
 * Deterministic Fisher-Yates shuffle seeded by `${responseId}:${questionId}`
 * so option order is randomized per respondent yet remains 100% stable across
 * draft saves and browser refreshes.
 */
export function deterministicShuffleOptions<T>(
  items: readonly T[],
  seed: string,
): T[] {
  if (items.length <= 1) return [...items];

  // FNV-1a 32-bit hash -> Mulberry32 PRNG
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }

  let state = h || 0x9e3779b9;
  const nextRand = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(nextRand() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

/**
 * Evaluates submitted answers for automated quality signals:
 *  1. `failed_screening` — attention/screening question answered incorrectly
 *  2. `speeding_extreme` — completed unrealistically fast (< max(8s, 2.5s/question) for >= 4 questions)
 *  3. `straight_lining`  — identical position/score chosen across >= 5 comparable choice/rating questions
 *
 * Mirrors the server-side SQL quality check inside `sandbox_response`.
 */
export function evaluateAutomatedResponseQuality(input: {
  questions: readonly QualityCheckQuestion[];
  answers: Readonly<Record<string, unknown>>;
  durationSeconds: number;
}): AutomatedQualityResult {
  const flags: AutoQualityFlag[] = [];
  let score = 100;

  // 1. Attention / Screening check questions
  const failedQuestionIds: string[] = [];
  for (const q of input.questions) {
    if (!q.is_screening) continue;
    const expectedValues = extractExpectedOptionValues(q.config_json);
    if (expectedValues.length === 0) continue;

    const rawAnswer = input.answers[q.id];
    const idToValue = new Map(q.options.map((opt) => [opt.id, opt.value]));
    const resolveValue = (ans: string) => idToValue.get(ans) ?? ans;

    if (q.question_type === "multiple_choice") {
      const chosen = Array.isArray(rawAnswer)
        ? Array.from(new Set(rawAnswer.map((v) => resolveValue(String(v)))))
        : [];
      const expectedSet = new Set(expectedValues);
      const exactMatch =
        chosen.length === expectedSet.size &&
        chosen.every((v) => expectedSet.has(v));
      if (!exactMatch) {
        failedQuestionIds.push(q.id);
      }
    } else if (
      q.question_type === "single_choice" ||
      q.question_type === "yes_no"
    ) {
      const chosen =
        typeof rawAnswer === "string" ? resolveValue(rawAnswer) : "";
      if (!expectedValues.includes(chosen)) {
        failedQuestionIds.push(q.id);
      }
    }
  }

  if (failedQuestionIds.length > 0) {
    score -= 50;
    flags.push({
      reasonCode: "failed_screening",
      severity: "high",
      details: {
        failedCount: failedQuestionIds.length,
        questionIds: failedQuestionIds,
      },
    });
  }

  // 2. Extreme Speeding check (surveys with >= 4 questions)
  const questionCount = input.questions.length;
  const minExpectedSeconds = Math.max(8, Math.ceil(questionCount * 2.5));
  if (questionCount >= 4 && input.durationSeconds < minExpectedSeconds) {
    score -= 35;
    flags.push({
      reasonCode: "speeding_extreme",
      severity: "high",
      details: {
        durationSeconds: input.durationSeconds,
        minExpectedSeconds,
        questionCount,
      },
    });
  }

  // 3. Straight-lining check (>= 5 answered single-choice with >=3 options or rating questions all identical)
  const comparableKeys: string[] = [];
  for (const q of input.questions) {
    const raw = input.answers[q.id];
    if (typeof raw !== "string" || !raw.trim()) continue;
    if (q.question_type === "rating") {
      comparableKeys.push(`rating:${raw.trim()}`);
    } else if (q.question_type === "single_choice" && q.options.length >= 3) {
      const idx = q.options.findIndex((o) => o.id === raw || o.value === raw);
      if (idx >= 0) {
        comparableKeys.push(`pos:${idx}`);
      }
    }
  }

  if (
    comparableKeys.length >= 5 &&
    new Set(comparableKeys).size === 1
  ) {
    score -= 30;
    flags.push({
      reasonCode: "straight_lining",
      severity: "medium",
      details: {
        matchedQuestions: comparableKeys.length,
        pattern: comparableKeys[0],
      },
    });
  }

  return {
    qualityScore: Math.max(0, Math.min(100, score)),
    flags,
  };
}
