import ExcelJS from "exceljs";
import { apiError } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import { neutralizeSpreadsheetCell } from "@/lib/security/hardening";
import { deriveProjectScopedPseudonym } from "@/lib/security/pseudonym";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/v1";
import {
  buildDemographicCrossTab,
  buildResearchCodebook,
  isCrossTabSupportedQuestionType,
  SMALL_CELL_THRESHOLD,
  type AnalyticsQuestionInput,
  type AnalyticsResponseInput,
  type DemographicDimension,
} from "@/modules/surveys/analytics";

function csvCell(value: unknown): string {
  const safe = neutralizeSpreadsheetCell(value);
  const escaped = safe.replace(/"/g, '""');
  return `"${escaped}"`;
}

function computeMedian(sorted: readonly number[]): number {
  if (sorted.length === 0) return 0;
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return Math.round(((sorted[mid - 1] + sorted[mid]) / 2) * 10) / 10;
}

function styleHeaderRow(row: ExcelJS.Row, variant: "navy" | "emerald" = "navy") {
  const bg = variant === "navy" ? "FF1A273D" : "FF147A63";
  row.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
  row.alignment = { vertical: "middle", horizontal: "left", wrapText: true };
  row.height = 24;
  row.eachCell((cell) => {
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: bg },
    };
    cell.border = {
      bottom: { style: "thin", color: { argb: "FF0D1524" } },
    };
  });
}

function styleSectionBanner(row: ExcelJS.Row, colSpan: number) {
  row.font = { bold: true, color: { argb: "FF084628" }, size: 11 };
  row.alignment = { vertical: "middle", horizontal: "left", wrapText: true };
  row.height = 22;
  for (let col = 1; col <= colSpan; col += 1) {
    const cell = row.getCell(col);
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFEBF5F1" },
    };
    cell.border = {
      top: { style: "thin", color: { argb: "FFBADBD0" } },
      bottom: { style: "thin", color: { argb: "FFBADBD0" } },
    };
  }
}

const STATUS_LABELS_TH: Record<string, string> = {
  SUBMITTED: "ส่งคำตอบแล้ว (รอตรวจสอบ)",
  APPROVED: "อนุมัติแล้ว",
  PAID: "จ่ายค่าตอบแทนแล้ว",
  FLAGGED: "ติดสัญญาณตรวจสอบ",
  APPEAL_PENDING: "อยู่ระหว่างพิจารณาอุทธรณ์",
};

const EXCEL_CROSS_TAB_DIMENSIONS: readonly DemographicDimension[] = [
  "gender",
  "region",
];

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id: projectId } = await context.params;
  const url = new URL(request.url);
  const format = url.searchParams.get("format") === "xlsx" ? "xlsx" : "csv";

  const supabase = await createSupabaseServerClient();
  const adminClient = createSupabaseAdminClient();
  if (!supabase || !adminClient) {
    return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503);
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    return apiError(ERROR_CODES.UNAUTHENTICATED, 401);
  }

  // Ownership check: only the project owner can export research data.
  const { data: project } = await supabase
    .from("research_projects")
    .select("id, title, owner_id")
    .eq("id", projectId)
    .eq("owner_id", user.id)
    .maybeSingle();

  if (!project) {
    return apiError(ERROR_CODES.NOT_FOUND, 404);
  }

  const { data: survey } = await adminClient
    .from("surveys")
    .select("id")
    .eq("project_id", projectId)
    .maybeSingle();

  if (!survey) {
    return apiError(ERROR_CODES.NOT_FOUND, 404);
  }

  // Fetch pseudonymized responses + answers ONLY.
  // Exclude WITHDRAWN and unpaid REJECTED_FINAL responses.
  // Never fetch email, full name, phone, national ID, KYC docs, or bank details.
  const { data: responses, error } = await adminClient
    .from("survey_responses")
    .select(
      "id, pseudonym_id, status, attempt_number, duration_seconds, started_at, submitted_at, response_answers(question_id, answer_json)",
    )
    .eq("survey_id", survey.id)
    .not("submitted_at", "is", null)
    .not("status", "in", "(WITHDRAWN,REJECTED_FINAL)")
    .order("started_at", { ascending: true });

  if (error) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  const rows = responses ?? [];

  // Collect all question IDs across answers for flat columns
  const questionIds = Array.from(
    new Set(
      rows.flatMap((r) =>
        ((r.response_answers as Array<{ question_id: string }> | null) ?? []).map(
          (a) => a.question_id,
        ),
      ),
    ),
  );

  // Fetch non-PII demographic attributes by non-null pseudonym_id
  const pseudonyms = Array.from(
    new Set(
      rows
        .map((r) => r.pseudonym_id)
        .filter((pid): pid is string => typeof pid === "string" && pid.length > 0),
    ),
  );
  const demoMap = new Map<string, Record<string, unknown>>();
  if (pseudonyms.length > 0) {
    const { data: demoRows } = await adminClient
      .from("respondent_profiles")
      .select("pseudonym_id, gender, region, education_level, occupations, income_range")
      .in("pseudonym_id", pseudonyms);
    for (const d of demoRows ?? []) {
      demoMap.set(d.pseudonym_id as string, d);
    }
  }

  const headers = [
    "response_id",
    "pseudonym_id",
    "status",
    "attempt_number",
    "duration_seconds",
    "started_at",
    "submitted_at",
    "gender",
    "region",
    "education_level",
    "occupations",
    "income_range",
    ...questionIds.map((qId) => `q_${qId}`),
  ];

  const dataRows = rows.map((r) => {
    const demo =
      typeof r.pseudonym_id === "string" ? demoMap.get(r.pseudonym_id) : undefined;
    const answerMap = new Map(
      ((r.response_answers as Array<{ question_id: string; answer_json: unknown }> | null) ?? []).map(
        (a) => [a.question_id, a.answer_json],
      ),
    );
    return [
      neutralizeSpreadsheetCell(r.id),
      neutralizeSpreadsheetCell(
        deriveProjectScopedPseudonym(
          projectId,
          typeof r.pseudonym_id === "string" ? r.pseudonym_id : null,
        ),
      ),
      neutralizeSpreadsheetCell(r.status),
      r.attempt_number,
      r.duration_seconds ?? "",
      neutralizeSpreadsheetCell(r.started_at),
      neutralizeSpreadsheetCell(r.submitted_at ?? ""),
      neutralizeSpreadsheetCell(demo?.gender ?? ""),
      neutralizeSpreadsheetCell(demo?.region ?? ""),
      neutralizeSpreadsheetCell(demo?.education_level ?? ""),
      neutralizeSpreadsheetCell(
        Array.isArray(demo?.occupations) ? (demo.occupations as string[]).join("; ") : "",
      ),
      neutralizeSpreadsheetCell(demo?.income_range ?? ""),
      ...questionIds.map((qId) => neutralizeSpreadsheetCell(answerMap.get(qId))),
    ];
  });

  if (format === "xlsx") {
    // Fetch survey structure for Sheet 2 (Codebook) & Sheet 4 (Cross-Tab)
    const { data: version } = await adminClient
      .from("survey_versions")
      .select(
        "id, survey_sections(title, sort_order, questions(id, text, question_type, is_required, is_screening, sort_order, question_options(id, label, value, sort_order)))",
      )
      .eq("survey_id", survey.id)
      .order("version_number", { ascending: false })
      .limit(1)
      .maybeSingle();

    const sections =
      (version?.survey_sections as Array<{
        title: string;
        sort_order: number;
        questions?: Array<{
          id: string;
          text: string;
          question_type: string;
          is_required: boolean;
          is_screening: boolean;
          sort_order: number;
          question_options?: Array<{
            id: string;
            label: string;
            value: string;
            sort_order: number;
          }>;
        }>;
      }> | null) ?? [];

    const analyticsQuestions: AnalyticsQuestionInput[] = [];
    for (const sec of [...sections].sort((a, b) => a.sort_order - b.sort_order)) {
      const secTitle = sec.title?.trim() || "คำถามหลัก";
      for (const q of [...(sec.questions ?? [])].sort(
        (a, b) => a.sort_order - b.sort_order,
      )) {
        const sortedOptions = [...(q.question_options ?? [])]
          .sort((a, b) => a.sort_order - b.sort_order)
          .map((opt) => ({
            id: String(opt.id),
            label: String(opt.label),
            value: String(opt.value),
          }));

        analyticsQuestions.push({
          id: String(q.id),
          sectionTitle: secTitle,
          text: String(q.text),
          questionType: String(q.question_type),
          isRequired: Boolean(q.is_required),
          isScreening: Boolean(q.is_screening),
          options: sortedOptions,
        });
      }
    }

    const analyticsResponses: AnalyticsResponseInput[] = rows.map((r) => {
      const demo =
        typeof r.pseudonym_id === "string"
          ? demoMap.get(r.pseudonym_id)
          : undefined;
      return {
        id: String(r.id),
        status: String(r.status),
        durationSeconds:
          typeof r.duration_seconds === "number" ? r.duration_seconds : null,
        qualityScore: null,
        answers: (
          (r.response_answers as Array<{
            question_id: string;
            answer_json: unknown;
          }> | null) ?? []
        ).map((a) => ({
          questionId: String(a.question_id),
          value: a.answer_json,
        })),
        demographics: demo
          ? {
              gender: typeof demo.gender === "string" ? demo.gender : null,
              region: typeof demo.region === "string" ? demo.region : null,
              educationLevel:
                typeof demo.education_level === "string"
                  ? demo.education_level
                  : null,
              incomeRange:
                typeof demo.income_range === "string"
                  ? demo.income_range
                  : null,
            }
          : undefined,
      };
    });

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "TobDee Research Platform";
    workbook.created = new Date();

    // =========================================================================
    // Sheet 1: Summary & Quality
    // =========================================================================
    const summarySheet = workbook.addWorksheet("Summary & Quality", {
      views: [{ state: "frozen", ySplit: 1 }],
    });
    summarySheet.columns = [
      { width: 34 },
      { width: 46 },
      { width: 22 },
    ];

    const summaryHead = summarySheet.addRow([
      neutralizeSpreadsheetCell("หัวข้อสรุปโครงการ (Project Summary & Quality)"),
      neutralizeSpreadsheetCell("รายละเอียด / ค่าสถิติ"),
      neutralizeSpreadsheetCell("หมายเหตุ"),
    ]);
    styleHeaderRow(summaryHead, "navy");

    const durations = rows
      .map((r) => r.duration_seconds)
      .filter((d): d is number => typeof d === "number" && d > 0)
      .sort((a, b) => a - b);
    const avgDuration =
      durations.length > 0
        ? Math.round(
            (durations.reduce((sum, d) => sum + d, 0) / durations.length) * 10,
          ) / 10
        : 0;
    const medianDuration = computeMedian(durations);
    const exportedAt = new Date().toISOString();

    const metaRows: Array<[string, string, string]> = [
      ["ชื่อโครงการวิจัย", String(project.title ?? ""), ""],
      ["รหัสโครงการ (Project ID)", String(project.id), ""],
      ["วันเวลาที่ส่งออกข้อมูล (UTC)", exportedAt, "สร้างอัตโนมัติโดยระบบ TobDee"],
      [
        "จำนวนคำตอบที่ใช้ได้ทั้งหมด",
        String(rows.length),
        "คัดรายการ WITHDRAWN และ REJECTED_FINAL ออกแล้ว",
      ],
      [
        "จำนวนคำถามในแบบสอบถาม",
        String(analyticsQuestions.length),
        "ดูรายละเอียดรหัสตัวเลือกในแผ่นงาน Codebook",
      ],
      [
        "เวลาตอบเฉลี่ย (Average Duration)",
        durations.length > 0 ? `${avgDuration} วินาที` : "ไม่มีข้อมูล",
        "",
      ],
      [
        "ค่ามัธยฐานเวลาตอบ (Median Duration)",
        durations.length > 0 ? `${medianDuration} วินาที` : "ไม่มีข้อมูล",
        "",
      ],
    ];
    for (const [k, v, note] of metaRows) {
      const r = summarySheet.addRow([
        neutralizeSpreadsheetCell(k),
        neutralizeSpreadsheetCell(v),
        neutralizeSpreadsheetCell(note),
      ]);
      r.getCell(1).font = { bold: true };
      r.alignment = { vertical: "middle", wrapText: true };
    }

    summarySheet.addRow([]);
    const statusBanner = summarySheet.addRow([
      neutralizeSpreadsheetCell("สรุปสถานะคำตอบ (Status Breakdown)"),
      neutralizeSpreadsheetCell("จำนวน (รายการ)"),
      neutralizeSpreadsheetCell("สัดส่วน (%)"),
    ]);
    styleSectionBanner(statusBanner, 3);

    const statusCounts = new Map<string, number>();
    for (const r of rows) {
      const st = String(r.status);
      statusCounts.set(st, (statusCounts.get(st) ?? 0) + 1);
    }
    if (statusCounts.size === 0) {
      summarySheet.addRow([
        neutralizeSpreadsheetCell("ยังไม่มีคำตอบในชุดข้อมูลนี้"),
        neutralizeSpreadsheetCell("0"),
        neutralizeSpreadsheetCell("0%"),
      ]);
    } else {
      for (const [st, cnt] of Array.from(statusCounts.entries()).sort(
        (a, b) => b[1] - a[1],
      )) {
        const pct =
          rows.length > 0 ? Math.round((cnt / rows.length) * 1000) / 10 : 0;
        const label = STATUS_LABELS_TH[st]
          ? `${st} (${STATUS_LABELS_TH[st]})`
          : st;
        summarySheet.addRow([
          neutralizeSpreadsheetCell(label),
          cnt,
          neutralizeSpreadsheetCell(`${pct}%`),
        ]);
      }
    }

    summarySheet.addRow([]);
    const ethicsBanner = summarySheet.addRow([
      neutralizeSpreadsheetCell(
        "มาตรฐานจริยธรรมการวิจัยและการคุ้มครองข้อมูลส่วนบุคคล (PDPA & /ethics)",
      ),
      neutralizeSpreadsheetCell(""),
      neutralizeSpreadsheetCell(""),
    ]);
    styleSectionBanner(ethicsBanner, 3);

    const ethicsStatements: Array<[string, string]> = [
      [
        "1. รหัสนามแฝงเฉพาะโครงการ (Project-Scoped Pseudonymization)",
        "คอลัมน์ pseudonym_id ถูกแปลงเป็นรหัสเฉพาะโครงการนี้เท่านั้น ไม่สามารถนำไปเชื่อมโยงข้ามโครงการ และไม่มีการส่งออกอีเมล ชื่อจริง หมายเลขโทรศัพท์ เลขบัตรประชาชน เอกสาร KYC หรือข้อมูลบัญชีธนาคาร",
      ],
      [
        "2. การคัดกรองคำตอบที่ถอนความยินยอม",
        "ระบบคัดคำตอบที่มีสถานะ WITHDRAWN และ REJECTED_FINAL ออกจากชุดข้อมูลโดยอัตโนมัติตามสิทธิของผู้เข้าร่วมวิจัย",
      ],
      [
        `3. มาตรการปกป้องข้อมูลกลุ่มย่อย (Small-Cell Suppression n < ${SMALL_CELL_THRESHOLD})`,
        `ในแผ่นงาน Cross-Tab (n>=5 Protected) เซลล์ที่มีจำนวนผู้ตอบน้อยกว่า ${SMALL_CELL_THRESHOLD} รายจะถูกระงับการแสดงผลเป็น "< ${SMALL_CELL_THRESHOLD} (สงวนสิทธิ์)" พร้อมมาตรการระงับเสริม (Complementary Suppression) เพื่อป้องกันการคำนวณย้อนกลับจากผลรวม`,
      ],
      [
        "4. ข้อตกลงห้ามระบุตัวตนย้อนกลับ (No Re-identification)",
        "ผู้เก็บข้อมูลต้องไม่นำชุดข้อมูลนี้ไปจับคู่กับฐานข้อมูลภายนอกหรือพยายามสืบหาตัวตนที่แท้จริงของผู้ตอบแบบสอบถาม ดูรายละเอียดเพิ่มเติมได้ที่นโยบาย /ethics ของตอบดี",
      ],
    ];
    for (const [title, detail] of ethicsStatements) {
      const r = summarySheet.addRow([
        neutralizeSpreadsheetCell(title),
        neutralizeSpreadsheetCell(detail),
        neutralizeSpreadsheetCell(""),
      ]);
      r.getCell(1).font = { bold: true };
      r.alignment = { vertical: "top", wrapText: true };
    }

    // =========================================================================
    // Sheet 2: Codebook
    // =========================================================================
    const codebookSheet = workbook.addWorksheet("Codebook", {
      views: [{ state: "frozen", ySplit: 1 }],
    });
    codebookSheet.columns = [
      { width: 10 },
      { width: 32 },
      { width: 30 },
      { width: 22 },
      { width: 46 },
      { width: 22 },
      { width: 14 },
      { width: 18 },
      { width: 48 },
    ];

    const codebookHead = codebookSheet.addRow(
      [
        "ข้อที่",
        "ชื่อคอลัมน์ (Responses)",
        "รหัสคำถาม (Question ID)",
        "หมวดหมู่ (Section)",
        "ข้อความคำถาม (Question Text)",
        "ประเภทคำถาม",
        "บังคับตอบ",
        "ข้อตรวจความตั้งใจ",
        "รหัสตัวเลือก (Option Codes)",
      ].map((h) => neutralizeSpreadsheetCell(h)),
    );
    styleHeaderRow(codebookHead, "emerald");

    const codebookRows = buildResearchCodebook(analyticsQuestions);
    if (codebookRows.length === 0) {
      codebookSheet.addRow([
        neutralizeSpreadsheetCell("—"),
        neutralizeSpreadsheetCell("—"),
        neutralizeSpreadsheetCell("—"),
        neutralizeSpreadsheetCell("—"),
        neutralizeSpreadsheetCell("ยังไม่มีโครงสร้างคำถามในแบบสอบถามรุ่นล่าสุด"),
        neutralizeSpreadsheetCell("—"),
        neutralizeSpreadsheetCell("—"),
        neutralizeSpreadsheetCell("—"),
        neutralizeSpreadsheetCell("—"),
      ]);
    } else {
      for (const item of codebookRows) {
        const r = codebookSheet.addRow([
          neutralizeSpreadsheetCell(item.index),
          neutralizeSpreadsheetCell(item.columnName),
          neutralizeSpreadsheetCell(item.questionId),
          neutralizeSpreadsheetCell(item.sectionTitle),
          neutralizeSpreadsheetCell(item.text),
          neutralizeSpreadsheetCell(
            `${item.questionTypeLabel} (${item.questionType})`,
          ),
          neutralizeSpreadsheetCell(item.isRequired ? "ใช่" : "ไม่"),
          neutralizeSpreadsheetCell(item.isScreening ? "ใช่" : "ไม่"),
          neutralizeSpreadsheetCell(item.optionCodes),
        ]);
        r.alignment = { vertical: "top", wrapText: true };
      }
    }

    // =========================================================================
    // Sheet 3: Responses (De-identified)
    // =========================================================================
    const responsesSheet = workbook.addWorksheet("Responses (De-identified)", {
      views: [{ state: "frozen", ySplit: 1 }],
    });
    const respHead = responsesSheet.addRow(
      headers.map((h) => neutralizeSpreadsheetCell(h)),
    );
    styleHeaderRow(respHead, "navy");

    for (const row of dataRows) {
      responsesSheet.addRow(row);
    }

    responsesSheet.columns.forEach((col, idx) => {
      if (idx <= 1) col.width = 28;
      else if (idx <= 6) col.width = 18;
      else if (idx <= 11) col.width = 20;
      else col.width = 24;
    });

    // =========================================================================
    // Sheet 4: Cross-Tab (n>=5 Protected)
    // =========================================================================
    const crossTabSheet = workbook.addWorksheet("Cross-Tab (n>=5 Protected)", {
      views: [{ state: "frozen", ySplit: 1 }],
    });

    const ctTopHeader = crossTabSheet.addRow([
      neutralizeSpreadsheetCell(
        `ตารางวิเคราะห์ไขว้ตามกลุ่มประชากร — คุ้มครองข้อมูลกลุ่มย่อย (n >= ${SMALL_CELL_THRESHOLD} Protected · มาตรฐาน /ethics)`,
      ),
    ]);
    styleHeaderRow(ctTopHeader, "emerald");

    const supportedQuestions = analyticsQuestions.filter((q) =>
      isCrossTabSupportedQuestionType(q.questionType),
    );

    let maxCrossTabCols = 4;

    if (supportedQuestions.length === 0 || analyticsResponses.length === 0) {
      crossTabSheet.addRow([
        neutralizeSpreadsheetCell(
          supportedQuestions.length === 0
            ? "ไม่มีคำถามประเภทตัวเลือก ใช่/ไม่ใช่ หรือให้คะแนนสำหรับสร้างตารางไขว้"
            : "ยังไม่มีคำตอบสำหรับสร้างตารางวิเคราะห์ไขว้ตามกลุ่มประชากร",
        ),
      ]);
    } else {
      for (let qIdx = 0; qIdx < supportedQuestions.length; qIdx += 1) {
        const q = supportedQuestions[qIdx];
        for (const dim of EXCEL_CROSS_TAB_DIMENSIONS) {
          const ct = buildDemographicCrossTab(
            q,
            analyticsResponses,
            dim,
            SMALL_CELL_THRESHOLD,
          );
          if (!ct || ct.columns.length === 0) continue;

          const colSpan = ct.columns.length + 2;
          maxCrossTabCols = Math.max(maxCrossTabCols, colSpan);

          crossTabSheet.addRow([]);
          const shieldSuffix = ct.ethicsProtectionApplied
            ? ` [คุ้มครองข้อมูลกลุ่มย่อย ${ct.totalSuppressedCells} เซลล์]`
            : "";
          const blockTitleRow = crossTabSheet.addRow([
            neutralizeSpreadsheetCell(
              `ข้อที่ ${qIdx + 1}: ${ct.questionText} — แยกตาม${ct.dimensionLabel}${shieldSuffix}`,
            ),
          ]);
          styleSectionBanner(blockTitleRow, colSpan);

          const tblHeaderRow = crossTabSheet.addRow([
            neutralizeSpreadsheetCell("ตัวเลือก / คะแนน"),
            ...ct.columns.map((col) =>
              neutralizeSpreadsheetCell(
                `${col.label} (n=${col.suppressed ? `< ${ct.threshold} (สงวนสิทธิ์)` : col.displayTotal})`,
              ),
            ),
            neutralizeSpreadsheetCell(
              `รวม (n=${ct.totalAnswered > 0 && ct.totalAnswered < ct.threshold ? `< ${ct.threshold} (สงวนสิทธิ์)` : ct.totalAnswered})`,
            ),
          ]);
          styleHeaderRow(tblHeaderRow, "navy");

          for (const row of ct.rows) {
            const excelCells = row.cells.map((cell) => {
              if (cell.suppressed) {
                return cell.suppressionReason === "primary"
                  ? neutralizeSpreadsheetCell(`< ${ct.threshold} (สงวนสิทธิ์)`)
                  : neutralizeSpreadsheetCell(
                      "สงวนสิทธิ์ (ป้องกันคำนวณย้อนกลับ)",
                    );
              }
              return neutralizeSpreadsheetCell(
                `${cell.count ?? 0} (${cell.displayPercent})`,
              );
            });

            const rowTotalText = row.totalSuppressed
              ? `< ${ct.threshold} (สงวนสิทธิ์)`
              : `${row.totalCount ?? 0} (${row.displayTotalPercent})`;

            const dataRow = crossTabSheet.addRow([
              neutralizeSpreadsheetCell(row.label),
              ...excelCells,
              neutralizeSpreadsheetCell(rowTotalText),
            ]);
            dataRow.alignment = { vertical: "middle", wrapText: true };
          }

          const grandTotalText =
            ct.totalAnswered > 0 && ct.totalAnswered < ct.threshold
              ? `< ${ct.threshold} (สงวนสิทธิ์)`
              : String(ct.totalAnswered);

          const footerRow = crossTabSheet.addRow([
            neutralizeSpreadsheetCell("รวมผู้ตอบในกลุ่ม"),
            ...ct.columns.map((col) =>
              neutralizeSpreadsheetCell(
                col.suppressed
                  ? `< ${ct.threshold} (สงวนสิทธิ์)`
                  : String(col.totalCount ?? 0),
              ),
            ),
            neutralizeSpreadsheetCell(grandTotalText),
          ]);
          footerRow.font = { bold: true };
        }
      }
    }

    crossTabSheet.getColumn(1).width = 36;
    for (let c = 2; c <= maxCrossTabCols; c += 1) {
      crossTabSheet.getColumn(c).width = 24;
    }

    const buffer = await workbook.xlsx.writeBuffer();
    return new Response(buffer as ArrayBuffer, {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="tobdee-survey-${projectId}.xlsx"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  // UTF-8 with BOM for Thai Excel compatibility
  const csvLines = [
    headers.map(csvCell).join(","),
    ...dataRows.map((row) => row.map(csvCell).join(",")),
  ];
  const csvContent = `\uFEFF${csvLines.join("\r\n")}`;

  return new Response(csvContent, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="tobdee-survey-${projectId}.csv"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
