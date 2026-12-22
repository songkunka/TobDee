export interface AnalyticsQuestionInput {
  id: string;
  sectionTitle: string;
  text: string;
  questionType: string;
  isRequired: boolean;
  isScreening: boolean;
  options: Array<{ id: string; label: string; value: string }>;
}

export interface AnalyticsResponseInput {
  id: string;
  status: string;
  durationSeconds: number | null;
  qualityScore: number | null;
  answers: Array<{ questionId: string; value: unknown }>;
}

export interface ChoiceDistributionRow {
  key: string;
  label: string;
  count: number;
  percent: number;
}

export interface QuestionAnalyticsResult {
  questionId: string;
  sectionTitle: string;
  text: string;
  questionType: string;
  isRequired: boolean;
  isScreening: boolean;
  answeredCount: number;
  skippedCount: number;
  choiceRows?: ChoiceDistributionRow[];
  ratingSummary?: {
    average: number;
    median: number;
    distribution: Array<{ score: number; count: number; percent: number }>;
  };
  numberSummary?: {
    min: number;
    average: number;
    median: number;
    max: number;
  };
  textEntries?: string[];
}

function computeMedian(sortedNumbers: readonly number[]): number {
  if (sortedNumbers.length === 0) return 0;
  const mid = Math.floor(sortedNumbers.length / 2);
  if (sortedNumbers.length % 2 === 1) {
    return sortedNumbers[mid];
  }
  return (sortedNumbers[mid - 1] + sortedNumbers[mid]) / 2;
}

function roundOne(n: number): number {
  return Math.round(n * 10) / 10;
}

export function aggregateQuestionAnalytics(
  questions: readonly AnalyticsQuestionInput[],
  responses: readonly AnalyticsResponseInput[],
): QuestionAnalyticsResult[] {
  const totalResponses = responses.length;

  // Build map: questionId -> list of raw non-empty values
  const valuesByQuestion = new Map<string, unknown[]>();
  for (const r of responses) {
    for (const ans of r.answers) {
      const v = ans.value;
      const isEmpty =
        v === null ||
        v === undefined ||
        (typeof v === "string" && v.trim() === "") ||
        (Array.isArray(v) && v.length === 0);
      if (isEmpty) continue;
      const list = valuesByQuestion.get(ans.questionId) ?? [];
      list.push(v);
      valuesByQuestion.set(ans.questionId, list);
    }
  }

  return questions.map((q) => {
    const rawValues = valuesByQuestion.get(q.id) ?? [];
    const answeredCount = rawValues.length;
    const skippedCount = Math.max(0, totalResponses - answeredCount);

    if (
      q.questionType === "single_choice" ||
      q.questionType === "multiple_choice" ||
      q.questionType === "yes_no"
    ) {
      const baseOptions =
        q.questionType === "yes_no"
          ? [
              { id: "yes", value: "yes", label: "ใช่" },
              { id: "no", value: "no", label: "ไม่ใช่" },
            ]
          : q.options;

      const countByKey = new Map<string, number>();
      for (const opt of baseOptions) {
        countByKey.set(opt.id, 0);
      }

      const keyLookup = new Map<string, string>();
      for (const opt of baseOptions) {
        keyLookup.set(opt.id, opt.id);
        keyLookup.set(opt.value, opt.id);
      }

      for (const val of rawValues) {
        const picks = Array.isArray(val) ? val : [val];
        const uniquePicks = new Set(picks.map((item) => String(item)));
        for (const p of uniquePicks) {
          const canonical = keyLookup.get(p) ?? p;
          countByKey.set(canonical, (countByKey.get(canonical) ?? 0) + 1);
        }
      }

      const choiceRows: ChoiceDistributionRow[] = baseOptions.map((opt) => {
        const count = countByKey.get(opt.id) ?? 0;
        const percent =
          answeredCount > 0 ? roundOne((count / answeredCount) * 100) : 0;
        return { key: opt.id, label: opt.label, count, percent };
      });

      return {
        questionId: q.id,
        sectionTitle: q.sectionTitle,
        text: q.text,
        questionType: q.questionType,
        isRequired: q.isRequired,
        isScreening: q.isScreening,
        answeredCount,
        skippedCount,
        choiceRows,
      };
    }

    if (q.questionType === "rating") {
      const nums = rawValues
        .map((v) => Number(v))
        .filter((n) => Number.isFinite(n))
        .sort((a, b) => a - b);

      const distCounts = new Map<number, number>([
        [1, 0],
        [2, 0],
        [3, 0],
        [4, 0],
        [5, 0],
      ]);
      for (const n of nums) {
        const bucket = Math.max(1, Math.min(5, Math.round(n)));
        distCounts.set(bucket, (distCounts.get(bucket) ?? 0) + 1);
      }

      const avg =
        nums.length > 0
          ? roundOne(nums.reduce((sum, n) => sum + n, 0) / nums.length)
          : 0;
      const median = nums.length > 0 ? roundOne(computeMedian(nums)) : 0;

      return {
        questionId: q.id,
        sectionTitle: q.sectionTitle,
        text: q.text,
        questionType: q.questionType,
        isRequired: q.isRequired,
        isScreening: q.isScreening,
        answeredCount: nums.length,
        skippedCount: Math.max(0, totalResponses - nums.length),
        ratingSummary: {
          average: avg,
          median,
          distribution: [5, 4, 3, 2, 1].map((score) => {
            const count = distCounts.get(score) ?? 0;
            const percent =
              nums.length > 0 ? roundOne((count / nums.length) * 100) : 0;
            return { score, count, percent };
          }),
        },
      };
    }

    if (q.questionType === "number") {
      const nums = rawValues
        .map((v) => Number(v))
        .filter((n) => Number.isFinite(n))
        .sort((a, b) => a - b);

      return {
        questionId: q.id,
        sectionTitle: q.sectionTitle,
        text: q.text,
        questionType: q.questionType,
        isRequired: q.isRequired,
        isScreening: q.isScreening,
        answeredCount: nums.length,
        skippedCount: Math.max(0, totalResponses - nums.length),
        numberSummary:
          nums.length > 0
            ? {
                min: nums[0],
                average: roundOne(
                  nums.reduce((sum, n) => sum + n, 0) / nums.length,
                ),
                median: roundOne(computeMedian(nums)),
                max: nums[nums.length - 1],
              }
            : undefined,
      };
    }

    const textEntries = rawValues
      .map((v) => (typeof v === "string" ? v.trim() : String(v)))
      .filter((s) => s.length > 0);

    return {
      questionId: q.id,
      sectionTitle: q.sectionTitle,
      text: q.text,
      questionType: q.questionType,
      isRequired: q.isRequired,
      isScreening: q.isScreening,
      answeredCount: textEntries.length,
      skippedCount: Math.max(0, totalResponses - textEntries.length),
      textEntries,
    };
  });
}
