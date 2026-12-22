import ExcelJS from "exceljs";
import { apiError } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import { neutralizeSpreadsheetCell } from "@/lib/security/hardening";
import { deriveProjectScopedPseudonym } from "@/lib/security/pseudonym";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/v1";

function csvCell(value: unknown): string {
  const safe = neutralizeSpreadsheetCell(value);
  const escaped = safe.replace(/"/g, '""');
  return `"${escaped}"`;
}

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
      r.id,
      deriveProjectScopedPseudonym(
        projectId,
        typeof r.pseudonym_id === "string" ? r.pseudonym_id : null,
      ),
      r.status,
      r.attempt_number,
      r.duration_seconds ?? "",
      r.started_at,
      r.submitted_at ?? "",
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
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Responses");
    sheet.addRow(headers.map((h) => neutralizeSpreadsheetCell(h)));
    for (const row of dataRows) {
      sheet.addRow(row);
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
