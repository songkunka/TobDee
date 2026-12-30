import {
  EDUCATION_OPTIONS,
  GENDER_OPTIONS,
  INCOME_RANGE_OPTIONS,
  REGION_OPTIONS,
} from "@/modules/profiles/options";

export const SMALL_CELL_THRESHOLD = 5;

export type DemographicDimension =
  | "gender"
  | "region"
  | "educationLevel"
  | "incomeRange";

export const DEMOGRAPHIC_DIMENSIONS: readonly DemographicDimension[] = [
  "gender",
  "region",
  "educationLevel",
  "incomeRange",
];

export const DEMOGRAPHIC_DIMENSION_LABELS: Record<DemographicDimension, string> =
  {
    gender: "เพศ",
    region: "ภูมิภาค",
    educationLevel: "ระดับการศึกษา",
    incomeRange: "ช่วงรายได้",
  };

export interface AnalyticsDemographics {
  gender?: string | null;
  region?: string | null;
  educationLevel?: string | null;
  incomeRange?: string | null;
}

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
  demographics?: AnalyticsDemographics;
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

export type SuppressionReason = "primary" | "complementary" | null;

export interface CrossTabColumn {
  key: string;
  label: string;
  totalCount: number | null;
  suppressed: boolean;
  displayTotal: string;
}

export interface CrossTabCell {
  columnKey: string;
  count: number | null;
  percent: number | null;
  suppressed: boolean;
  suppressionReason: SuppressionReason;
  displayCount: string;
  displayPercent: string;
}

export interface CrossTabRow {
  key: string;
  label: string;
  cells: CrossTabCell[];
  totalCount: number | null;
  totalPercent: number | null;
  totalSuppressed: boolean;
  displayTotal: string;
  displayTotalPercent: string;
}

export interface DemographicCrossTabResult {
  questionId: string;
  questionText: string;
  questionType: string;
  dimension: DemographicDimension;
  dimensionLabel: string;
  threshold: number;
  totalAnswered: number;
  columns: CrossTabColumn[];
  rows: CrossTabRow[];
  primarySuppressedCells: number;
  complementarySuppressedCells: number;
  totalSuppressedCells: number;
  ethicsProtectionApplied: boolean;
}

export interface DemographicBucket {
  key: string;
  label: string;
  count: number | null;
  percent: number | null;
  suppressed: boolean;
  suppressionReason: SuppressionReason;
  displayCount: string;
  displayPercent: string;
}

export interface DemographicDimensionSummary {
  dimension: DemographicDimension;
  label: string;
  threshold: number;
  totalResponses: number;
  knownResponses: number;
  buckets: DemographicBucket[];
  suppressedBucketCount: number;
  ethicsProtectionApplied: boolean;
}

export interface ResearchCodebookRow {
  index: number;
  questionId: string;
  columnName: string;
  sectionTitle: string;
  text: string;
  questionType: string;
  questionTypeLabel: string;
  isRequired: boolean;
  isScreening: boolean;
  optionCodes: string;
}

const UNSPECIFIED_KEY = "__unspecified__";
const UNSPECIFIED_LABEL = "ไม่ระบุ";
const DECLINE_VALUE = "prefer_not_to_say";
const DECLINE_LABEL = "ไม่ประสงค์ระบุ";

const CROSS_TAB_SUPPORTED_TYPES = new Set([
  "single_choice",
  "multiple_choice",
  "yes_no",
  "rating",
]);

const DIMENSION_OPTIONS_MAP: Record<
  DemographicDimension,
  readonly { value: string; label: string }[]
> = {
  gender: GENDER_OPTIONS,
  region: REGION_OPTIONS,
  educationLevel: EDUCATION_OPTIONS,
  incomeRange: INCOME_RANGE_OPTIONS,
};

const QUESTION_TYPE_LABELS: Record<string, string> = {
  single_choice: "เลือกตอบข้อเดียว",
  multiple_choice: "เลือกตอบหลายข้อ",
  yes_no: "ใช่ / ไม่ใช่",
  rating: "ให้คะแนน (1–5)",
  number: "ตัวเลข",
  short_text: "ข้อความสั้น",
  long_text: "ข้อความยาว",
  date: "วันที่",
};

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

function isEmptyAnswer(v: unknown): boolean {
  return (
    v === null ||
    v === undefined ||
    (typeof v === "string" && v.trim() === "") ||
    (Array.isArray(v) && v.length === 0)
  );
}

export function isCrossTabSupportedQuestionType(questionType: string): boolean {
  return CROSS_TAB_SUPPORTED_TYPES.has(questionType);
}

export function resolveDemographicCategory(
  dimension: DemographicDimension,
  rawValue: string | null | undefined,
): { key: string; label: string } {
  if (typeof rawValue !== "string" || rawValue.trim() === "") {
    return { key: UNSPECIFIED_KEY, label: UNSPECIFIED_LABEL };
  }
  const normalized = rawValue.trim();
  if (normalized === DECLINE_VALUE) {
    return { key: DECLINE_VALUE, label: DECLINE_LABEL };
  }
  const options = DIMENSION_OPTIONS_MAP[dimension];
  const matched = options.find((opt) => opt.value === normalized);
  if (matched) {
    return { key: matched.value, label: matched.label };
  }
  return { key: normalized, label: normalized };
}

function compareDemographicKeys(
  dimension: DemographicDimension,
  a: string,
  b: string,
): number {
  if (a === b) return 0;
  if (a === UNSPECIFIED_KEY) return 1;
  if (b === UNSPECIFIED_KEY) return -1;
  if (a === DECLINE_VALUE) return 1;
  if (b === DECLINE_VALUE) return -1;

  const options = DIMENSION_OPTIONS_MAP[dimension];
  const idxA = options.findIndex((opt) => opt.value === a);
  const idxB = options.findIndex((opt) => opt.value === b);
  if (idxA !== -1 && idxB !== -1) return idxA - idxB;
  if (idxA !== -1) return -1;
  if (idxB !== -1) return 1;
  return a.localeCompare(b, "th");
}

function formatSuppressedCount(
  reason: SuppressionReason,
  threshold: number,
): string {
  if (reason === "primary") {
    return `< ${threshold}`;
  }
  return "สงวนสิทธิ์";
}

export function buildDemographicCrossTab(
  question: AnalyticsQuestionInput,
  responses: readonly AnalyticsResponseInput[],
  dimension: DemographicDimension,
  threshold = SMALL_CELL_THRESHOLD,
): DemographicCrossTabResult | null {
  if (!isCrossTabSupportedQuestionType(question.questionType)) {
    return null;
  }

  const effectiveThreshold = Math.max(1, Math.floor(threshold));

  // Determine canonical rows for the question
  const rowDefs: Array<{ key: string; label: string }> =
    question.questionType === "yes_no"
      ? [
          { key: "yes", label: "ใช่" },
          { key: "no", label: "ไม่ใช่" },
        ]
      : question.questionType === "rating"
        ? [5, 4, 3, 2, 1].map((score) => ({
            key: String(score),
            label: `${score} ดาว`,
          }))
        : question.options.map((opt) => ({
            key: opt.id,
            label: opt.label,
          }));

  const rowIndexByKey = new Map<string, number>();
  rowDefs.forEach((r, idx) => rowIndexByKey.set(r.key, idx));

  const optionValueLookup = new Map<string, string>();
  if (question.questionType === "yes_no") {
    optionValueLookup.set("yes", "yes");
    optionValueLookup.set("no", "no");
  } else if (
    question.questionType === "single_choice" ||
    question.questionType === "multiple_choice"
  ) {
    for (const opt of question.options) {
      optionValueLookup.set(opt.id, opt.id);
      optionValueLookup.set(opt.value, opt.id);
    }
  }

  // Extract answered entries with demographic category
  const colLabelByKey = new Map<string, string>();
  const colAnsweredCount = new Map<string, number>();
  const rawCellMap = new Map<string, number>(); // `${rowKey}::${colKey}` -> count
  let totalAnswered = 0;

  for (const resp of responses) {
    const ans = resp.answers.find(
      (a) => a.questionId === question.id && !isEmptyAnswer(a.value),
    );
    if (!ans) continue;

    const rawDemoValue = resp.demographics?.[dimension] ?? null;
    const category = resolveDemographicCategory(dimension, rawDemoValue);

    if (question.questionType === "rating") {
      const num = Number(ans.value);
      if (!Number.isFinite(num)) continue;
      const bucket = String(Math.max(1, Math.min(5, Math.round(num))));
      totalAnswered += 1;
      colLabelByKey.set(category.key, category.label);
      colAnsweredCount.set(
        category.key,
        (colAnsweredCount.get(category.key) ?? 0) + 1,
      );
      const cellKey = `${bucket}::${category.key}`;
      rawCellMap.set(cellKey, (rawCellMap.get(cellKey) ?? 0) + 1);
    } else {
      const picks = Array.isArray(ans.value) ? ans.value : [ans.value];
      const uniquePicks = new Set(picks.map((item) => String(item)));
      totalAnswered += 1;
      colLabelByKey.set(category.key, category.label);
      colAnsweredCount.set(
        category.key,
        (colAnsweredCount.get(category.key) ?? 0) + 1,
      );

      for (const p of uniquePicks) {
        const canonical = optionValueLookup.get(p) ?? p;
        if (!rowIndexByKey.has(canonical)) {
          rowIndexByKey.set(canonical, rowDefs.length);
          rowDefs.push({ key: canonical, label: canonical });
        }
        const cellKey = `${canonical}::${category.key}`;
        rawCellMap.set(cellKey, (rawCellMap.get(cellKey) ?? 0) + 1);
      }
    }
  }

  const colKeys = Array.from(colLabelByKey.keys()).sort((a, b) =>
    compareDemographicKeys(dimension, a, b),
  );

  const rowCount = rowDefs.length;
  const colCount = colKeys.length;

  // Build numeric matrix raw[r][c]
  const raw: number[][] = Array.from({ length: rowCount }, (_, r) =>
    Array.from({ length: colCount }, (_, c) => {
      const key = `${rowDefs[r].key}::${colKeys[c]}`;
      return rawCellMap.get(key) ?? 0;
    }),
  );

  // Primary small-cell suppression: 0 < count < threshold
  const reasons: SuppressionReason[][] = Array.from(
    { length: rowCount },
    (_, r) =>
      Array.from({ length: colCount }, (_, c) => {
        const count = raw[r][c];
        if (count > 0 && count < effectiveThreshold) {
          return "primary";
        }
        return null;
      }),
  );

  // Iterative complementary suppression across rows and columns:
  // If a row or column has exactly 1 suppressed non-zero cell, also suppress
  // the next smallest non-zero unsuppressed cell so totals cannot be subtracted
  // to deduce the protected cell.
  let changed = true;
  let guard = 0;
  const maxIterations = (rowCount + colCount) * 4 + 12;

  while (changed && guard < maxIterations) {
    changed = false;
    guard += 1;

    for (let r = 0; r < rowCount; r += 1) {
      const suppressedCols: number[] = [];
      const unsuppressedCols: number[] = [];
      for (let c = 0; c < colCount; c += 1) {
        if (raw[r][c] <= 0) continue;
        if (reasons[r][c] !== null) {
          suppressedCols.push(c);
        } else {
          unsuppressedCols.push(c);
        }
      }
      if (suppressedCols.length === 1 && unsuppressedCols.length > 0) {
        unsuppressedCols.sort((a, b) => raw[r][a] - raw[r][b]);
        reasons[r][unsuppressedCols[0]] = "complementary";
        changed = true;
      }
    }

    for (let c = 0; c < colCount; c += 1) {
      const suppressedRows: number[] = [];
      const unsuppressedRows: number[] = [];
      for (let r = 0; r < rowCount; r += 1) {
        if (raw[r][c] <= 0) continue;
        if (reasons[r][c] !== null) {
          suppressedRows.push(r);
        } else {
          unsuppressedRows.push(r);
        }
      }
      if (suppressedRows.length === 1 && unsuppressedRows.length > 0) {
        unsuppressedRows.sort((a, b) => raw[a][c] - raw[b][c]);
        reasons[unsuppressedRows[0]][c] = "complementary";
        changed = true;
      }
    }
  }

  let primarySuppressedCells = 0;
  let complementarySuppressedCells = 0;
  for (let r = 0; r < rowCount; r += 1) {
    for (let c = 0; c < colCount; c += 1) {
      if (reasons[r][c] === "primary") primarySuppressedCells += 1;
      else if (reasons[r][c] === "complementary")
        complementarySuppressedCells += 1;
    }
  }

  const columns: CrossTabColumn[] = colKeys.map((colKey, c) => {
    const answered = colAnsweredCount.get(colKey) ?? 0;
    const nonZeroRowsInCol = raw.reduce(
      (acc, row) => acc + (row[c] > 0 ? 1 : 0),
      0,
    );
    const suppressedRowsInCol = reasons.reduce(
      (acc, row, r) => acc + (raw[r][c] > 0 && row[c] !== null ? 1 : 0),
      0,
    );
    const colSuppressed =
      (answered > 0 && answered < effectiveThreshold) ||
      (nonZeroRowsInCol === 1 && suppressedRowsInCol === 1);

    return {
      key: colKey,
      label: colLabelByKey.get(colKey) ?? colKey,
      totalCount: colSuppressed ? null : answered,
      suppressed: colSuppressed,
      displayTotal: colSuppressed
        ? `< ${effectiveThreshold}`
        : answered.toLocaleString("th-TH"),
    };
  });

  const rows: CrossTabRow[] = rowDefs.map((rowDef, r) => {
    const rowSum = raw[r].reduce((sum, n) => sum + n, 0);
    const nonZeroColsInRow = raw[r].reduce((acc, n) => acc + (n > 0 ? 1 : 0), 0);
    const suppressedColsInRow = reasons[r].reduce(
      (acc, reason, c) => acc + (raw[r][c] > 0 && reason !== null ? 1 : 0),
      0,
    );
    const rowTotalSuppressed =
      (rowSum > 0 && rowSum < effectiveThreshold) ||
      (nonZeroColsInRow === 1 && suppressedColsInRow === 1);

    const cells: CrossTabCell[] = colKeys.map((colKey, c) => {
      const rawCount = raw[r][c];
      const reason = reasons[r][c];
      const suppressed = reason !== null;
      const colTotal = colAnsweredCount.get(colKey) ?? 0;

      if (suppressed) {
        return {
          columnKey: colKey,
          count: null,
          percent: null,
          suppressed: true,
          suppressionReason: reason,
          displayCount: formatSuppressedCount(reason, effectiveThreshold),
          displayPercent: "—",
        };
      }

      const pct =
        colTotal > 0 ? roundOne((rawCount / colTotal) * 100) : 0;
      return {
        columnKey: colKey,
        count: rawCount,
        percent: pct,
        suppressed: false,
        suppressionReason: null,
        displayCount: rawCount.toLocaleString("th-TH"),
        displayPercent: `${pct}%`,
      };
    });

    const rowTotalPercent =
      !rowTotalSuppressed && totalAnswered > 0
        ? roundOne((rowSum / totalAnswered) * 100)
        : null;

    return {
      key: rowDef.key,
      label: rowDef.label,
      cells,
      totalCount: rowTotalSuppressed ? null : rowSum,
      totalPercent: rowTotalPercent,
      totalSuppressed: rowTotalSuppressed,
      displayTotal: rowTotalSuppressed
        ? `< ${effectiveThreshold}`
        : rowSum.toLocaleString("th-TH"),
      displayTotalPercent:
        rowTotalPercent !== null ? `${rowTotalPercent}%` : "—",
    };
  });

  const totalSuppressedCells =
    primarySuppressedCells + complementarySuppressedCells;
  const anyTotalSuppressed =
    columns.some((col) => col.suppressed) ||
    rows.some((row) => row.totalSuppressed);

  return {
    questionId: question.id,
    questionText: question.text,
    questionType: question.questionType,
    dimension,
    dimensionLabel: DEMOGRAPHIC_DIMENSION_LABELS[dimension],
    threshold: effectiveThreshold,
    totalAnswered,
    columns,
    rows,
    primarySuppressedCells,
    complementarySuppressedCells,
    totalSuppressedCells,
    ethicsProtectionApplied: totalSuppressedCells > 0 || anyTotalSuppressed,
  };
}

export function aggregateDemographicSummary(
  responses: readonly AnalyticsResponseInput[],
  threshold = SMALL_CELL_THRESHOLD,
): DemographicDimensionSummary[] {
  const effectiveThreshold = Math.max(1, Math.floor(threshold));
  const totalResponses = responses.length;

  return DEMOGRAPHIC_DIMENSIONS.map((dimension) => {
    const counts = new Map<string, { label: string; count: number }>();
    let knownResponses = 0;

    for (const resp of responses) {
      const rawValue = resp.demographics?.[dimension] ?? null;
      const cat = resolveDemographicCategory(dimension, rawValue);
      if (cat.key !== UNSPECIFIED_KEY) {
        knownResponses += 1;
      }
      const prev = counts.get(cat.key);
      if (prev) {
        prev.count += 1;
      } else {
        counts.set(cat.key, { label: cat.label, count: 1 });
      }
    }

    const sortedKeys = Array.from(counts.keys()).sort((a, b) =>
      compareDemographicKeys(dimension, a, b),
    );

    const reasons: SuppressionReason[] = sortedKeys.map((key) => {
      const c = counts.get(key)!.count;
      return c > 0 && c < effectiveThreshold ? "primary" : null;
    });

    // Complementary suppression when exactly 1 bucket is suppressed
    const suppressedIndices: number[] = [];
    const unsuppressedIndices: number[] = [];
    sortedKeys.forEach((key, idx) => {
      const c = counts.get(key)!.count;
      if (c <= 0) return;
      if (reasons[idx] !== null) suppressedIndices.push(idx);
      else unsuppressedIndices.push(idx);
    });

    if (suppressedIndices.length === 1 && unsuppressedIndices.length > 0) {
      unsuppressedIndices.sort(
        (a, b) =>
          counts.get(sortedKeys[a])!.count - counts.get(sortedKeys[b])!.count,
      );
      reasons[unsuppressedIndices[0]] = "complementary";
    }

    let suppressedBucketCount = 0;
    const buckets: DemographicBucket[] = sortedKeys.map((key, idx) => {
      const entry = counts.get(key)!;
      const reason = reasons[idx];
      const suppressed = reason !== null;
      if (suppressed) {
        suppressedBucketCount += 1;
        return {
          key,
          label: entry.label,
          count: null,
          percent: null,
          suppressed: true,
          suppressionReason: reason,
          displayCount: formatSuppressedCount(reason, effectiveThreshold),
          displayPercent: "—",
        };
      }
      const pct =
        totalResponses > 0 ? roundOne((entry.count / totalResponses) * 100) : 0;
      return {
        key,
        label: entry.label,
        count: entry.count,
        percent: pct,
        suppressed: false,
        suppressionReason: null,
        displayCount: entry.count.toLocaleString("th-TH"),
        displayPercent: `${pct}%`,
      };
    });

    return {
      dimension,
      label: DEMOGRAPHIC_DIMENSION_LABELS[dimension],
      threshold: effectiveThreshold,
      totalResponses,
      knownResponses,
      buckets,
      suppressedBucketCount,
      ethicsProtectionApplied: suppressedBucketCount > 0,
    };
  });
}

export function buildResearchCodebook(
  questions: readonly AnalyticsQuestionInput[],
): ResearchCodebookRow[] {
  return questions.map((q, idx) => {
    let optionCodes = "—";
    if (q.questionType === "yes_no") {
      optionCodes = "yes = ใช่ | no = ไม่ใช่";
    } else if (q.questionType === "rating") {
      optionCodes = "1–5 (1 = น้อยที่สุด, 5 = มากที่สุด)";
    } else if (q.options.length > 0) {
      optionCodes = q.options
        .map((opt) => `${opt.value} = ${opt.label}`)
        .join(" | ");
    }

    return {
      index: idx + 1,
      questionId: q.id,
      columnName: `q_${q.id}`,
      sectionTitle: q.sectionTitle,
      text: q.text,
      questionType: q.questionType,
      questionTypeLabel: QUESTION_TYPE_LABELS[q.questionType] ?? q.questionType,
      isRequired: q.isRequired,
      isScreening: q.isScreening,
      optionCodes,
    };
  });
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
      if (isEmptyAnswer(v)) continue;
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
