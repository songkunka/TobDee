import ExcelJS from "exceljs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getServerMock, getAdminMock } = vi.hoisted(() => ({
  getServerMock: vi.fn(),
  getAdminMock: vi.fn(),
}));

vi.mock("@/lib/supabase/v1", () => ({
  createSupabaseServerClient: async () => getServerMock(),
  createSupabaseAdminClient: () => getAdminMock(),
}));

import { GET as exportProjectGet } from "@/app/api/v1/my-surveys/[id]/export/route";
import {
  aggregateDemographicSummary,
  buildDemographicCrossTab,
  buildResearchCodebook,
  SMALL_CELL_THRESHOLD,
  type AnalyticsQuestionInput,
  type AnalyticsResponseInput,
} from "@/modules/surveys/analytics";

const PROJECT_ID = "11111111-1111-4111-8111-111111111111";
const SURVEY_ID = "22222222-2222-4222-8222-222222222222";
const OWNER_ID = "33333333-3333-4333-8333-333333333333";

function makeChoiceResponse(
  id: string,
  answerVal: string,
  gender: string | null,
  region: string | null = "bangkok",
  textVal?: string,
): AnalyticsResponseInput {
  return {
    id,
    status: "APPROVED",
    durationSeconds: 45,
    qualityScore: 100,
    answers: [
      { questionId: "q-pref", value: answerVal },
      ...(textVal !== undefined ? [{ questionId: "q-text", value: textVal }] : []),
    ],
    demographics: {
      gender,
      region,
      educationLevel: "bachelor",
      incomeRange: "15001_30000",
    },
  };
}

describe("Research Analytics, Small-Cell Suppression (n < 5) & 4-Sheet Excel Export", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  describe("buildDemographicCrossTab()", () => {
    const choiceQuestion: AnalyticsQuestionInput = {
      id: "q-pref",
      sectionTitle: "ตอนที่ 1",
      text: "ช่องทางหลักที่ใช้งาน",
      questionType: "single_choice",
      isRequired: true,
      isScreening: false,
      options: [
        { id: "opt-a", label: "แอปมือถือ", value: "mobile" },
        { id: "opt-b", label: "เว็บไซต์", value: "web" },
      ],
    };

    it("applies Primary Small-Cell Suppression (0 < count < 5) and Complementary Suppression so totals cannot be back-calculated", () => {
      // Matrix (rows = opt-a, opt-b; cols = male, female, non_binary):
      // opt-a: male=2 (<5 primary), female=10, non_binary=6 -> row has 1 primary => complementary suppresses non_binary (next smallest=6)
      // opt-b: male=7, female=9, non_binary=8 -> male col has 1 primary => complementary suppresses opt-b/male (7)
      //        then opt-b row has 1 suppressed (male) => complementary suppresses next smallest in opt-b (non_binary=8)
      const responses: AnalyticsResponseInput[] = [
        // opt-a
        ...Array.from({ length: 2 }, (_, i) =>
          makeChoiceResponse(`am-${i}`, "opt-a", "male"),
        ),
        ...Array.from({ length: 10 }, (_, i) =>
          makeChoiceResponse(`af-${i}`, "opt-a", "female"),
        ),
        ...Array.from({ length: 6 }, (_, i) =>
          makeChoiceResponse(`an-${i}`, "opt-a", "non_binary"),
        ),
        // opt-b
        ...Array.from({ length: 7 }, (_, i) =>
          makeChoiceResponse(`bm-${i}`, "opt-b", "male"),
        ),
        ...Array.from({ length: 9 }, (_, i) =>
          makeChoiceResponse(`bf-${i}`, "opt-b", "female"),
        ),
        ...Array.from({ length: 8 }, (_, i) =>
          makeChoiceResponse(`bn-${i}`, "opt-b", "non_binary"),
        ),
      ];

      const ct = buildDemographicCrossTab(
        choiceQuestion,
        responses,
        "gender",
        SMALL_CELL_THRESHOLD,
      );
      expect(ct).not.toBeNull();
      expect(ct!.threshold).toBe(5);
      expect(ct!.ethicsProtectionApplied).toBe(true);
      expect(ct!.primarySuppressedCells).toBe(1);
      expect(ct!.complementarySuppressedCells).toBeGreaterThanOrEqual(2);
      expect(ct!.totalSuppressedCells).toBe(
        ct!.primarySuppressedCells + ct!.complementarySuppressedCells,
      );

      const rowA = ct!.rows.find((r) => r.key === "opt-a")!;
      const cellAMale = rowA.cells.find((c) => c.columnKey === "male")!;
      expect(cellAMale.suppressed).toBe(true);
      expect(cellAMale.suppressionReason).toBe("primary");
      expect(cellAMale.count).toBeNull();
      expect(cellAMale.displayCount).toBe("< 5");
      expect(cellAMale.displayPercent).toBe("—");

      // Complementary suppression on rowA prevents subtracting from rowA total
      const rowASuppressedCount = rowA.cells.filter((c) => c.suppressed).length;
      expect(rowASuppressedCount).toBeGreaterThanOrEqual(2);
      const cellANonBinary = rowA.cells.find((c) => c.columnKey === "non_binary")!;
      expect(cellANonBinary.suppressed).toBe(true);
      expect(cellANonBinary.suppressionReason).toBe("complementary");
      expect(cellANonBinary.count).toBeNull();

      // Unaffected large cells (female column: 10 and 9) retain exact counts and percentages
      const cellAFemale = rowA.cells.find((c) => c.columnKey === "female")!;
      expect(cellAFemale.suppressed).toBe(false);
      expect(cellAFemale.count).toBe(10);
      expect(cellAFemale.percent).toBe(52.6);

      // Verify no row or column has exactly 1 suppressed non-zero cell
      for (const row of ct!.rows) {
        const suppressedInRow = row.cells.filter((c) => c.suppressed).length;
        expect(suppressedInRow).not.toBe(1);
      }
      for (let colIdx = 0; colIdx < ct!.columns.length; colIdx += 1) {
        const suppressedInCol = ct!.rows.filter(
          (r) => r.cells[colIdx]?.suppressed,
        ).length;
        expect(suppressedInCol).not.toBe(1);
      }
    });

    it("shows exact counts and percentages when every non-zero cell is >= 5", () => {
      const responses: AnalyticsResponseInput[] = [
        ...Array.from({ length: 6 }, (_, i) =>
          makeChoiceResponse(`m-a-${i}`, "opt-a", "male"),
        ),
        ...Array.from({ length: 5 }, (_, i) =>
          makeChoiceResponse(`m-b-${i}`, "opt-b", "male"),
        ),
        ...Array.from({ length: 8 }, (_, i) =>
          makeChoiceResponse(`f-a-${i}`, "opt-a", "female"),
        ),
        ...Array.from({ length: 7 }, (_, i) =>
          makeChoiceResponse(`f-b-${i}`, "opt-b", "female"),
        ),
      ];

      const ct = buildDemographicCrossTab(choiceQuestion, responses, "gender");
      expect(ct).not.toBeNull();
      expect(ct!.ethicsProtectionApplied).toBe(false);
      expect(ct!.totalSuppressedCells).toBe(0);

      const rowA = ct!.rows.find((r) => r.key === "opt-a")!;
      const cellMale = rowA.cells.find((c) => c.columnKey === "male")!;
      expect(cellMale.suppressed).toBe(false);
      expect(cellMale.count).toBe(6);
      expect(cellMale.percent).toBe(54.5);
    });

    it("returns null for free-text questions", () => {
      const textQ: AnalyticsQuestionInput = {
        id: "q-text",
        sectionTitle: "ตอนที่ 2",
        text: "ข้อเสนอแนะ",
        questionType: "long_text",
        isRequired: false,
        isScreening: false,
        options: [],
      };
      expect(buildDemographicCrossTab(textQ, [], "gender")).toBeNull();
    });
  });

  describe("aggregateDemographicSummary() & buildResearchCodebook()", () => {
    it("summarizes demographic buckets with primary and complementary suppression", () => {
      const responses: AnalyticsResponseInput[] = [
        ...Array.from({ length: 8 }, (_, i) =>
          makeChoiceResponse(`f-${i}`, "opt-a", "female", "bangkok"),
        ),
        ...Array.from({ length: 6 }, (_, i) =>
          makeChoiceResponse(`m-${i}`, "opt-a", "male", "central"),
        ),
        ...Array.from({ length: 2 }, (_, i) =>
          makeChoiceResponse(`nb-${i}`, "opt-a", "non_binary", "north"),
        ),
      ];

      const summary = aggregateDemographicSummary(responses, 5);
      const genderSummary = summary.find((s) => s.dimension === "gender")!;
      expect(genderSummary.ethicsProtectionApplied).toBe(true);
      expect(genderSummary.suppressedBucketCount).toBe(2);

      const nb = genderSummary.buckets.find((b) => b.key === "non_binary")!;
      expect(nb.suppressed).toBe(true);
      expect(nb.suppressionReason).toBe("primary");
      expect(nb.displayCount).toBe("< 5");

      const male = genderSummary.buckets.find((b) => b.key === "male")!;
      expect(male.suppressed).toBe(true);
      expect(male.suppressionReason).toBe("complementary");

      const female = genderSummary.buckets.find((b) => b.key === "female")!;
      expect(female.suppressed).toBe(false);
      expect(female.count).toBe(8);
      expect(female.percent).toBe(50);
    });

    it("builds structured research codebook entries for choice, yes_no, rating, and text questions", () => {
      const codebook = buildResearchCodebook([
        {
          id: "q1",
          sectionTitle: "ตอนที่ 1",
          text: "อุปกรณ์ที่ใช้",
          questionType: "single_choice",
          isRequired: true,
          isScreening: false,
          options: [
            { id: "o1", value: "phone", label: "มือถือ" },
            { id: "o2", value: "pc", label: "คอมพิวเตอร์" },
          ],
        },
        {
          id: "q2",
          sectionTitle: "ตอนที่ 1",
          text: "ยืนยันความตั้งใจ",
          questionType: "yes_no",
          isRequired: true,
          isScreening: true,
          options: [],
        },
        {
          id: "q3",
          sectionTitle: "ตอนที่ 2",
          text: "คะแนนความพึงพอใจ",
          questionType: "rating",
          isRequired: false,
          isScreening: false,
          options: [],
        },
      ]);

      expect(codebook).toHaveLength(3);
      expect(codebook[0]).toMatchObject({
        index: 1,
        questionId: "q1",
        columnName: "q_q1",
        optionCodes: "phone = มือถือ | pc = คอมพิวเตอร์",
      });
      expect(codebook[1].optionCodes).toContain("yes = ใช่");
      expect(codebook[1].isScreening).toBe(true);
      expect(codebook[2].optionCodes).toContain("1–5");
    });
  });

  describe("GET /api/v1/my-surveys/[id]/export?format=xlsx", () => {
    it("exports a 4-sheet ExcelJS workbook with formula neutralization, zero PII, and masked < 5 Cross-Tab cells", async () => {
      const rawPseudonyms = Array.from(
        { length: 14 },
        (_, i) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(i + 1).padStart(12, "0")}`,
      );

      // 14 responses:
      // - 6 female/bangkok choosing opt-a (large cell >= 5)
      // - 6 male/central choosing opt-b (large cell >= 5)
      // - 2 male/bangkok choosing opt-a (SMALL CELL = 2 -> must be suppressed as < 5!)
      const dbResponses = rawPseudonyms.map((pid, idx) => {
        const isSmallCell = idx >= 12;
        const isFemaleGroup = idx < 6;
        const choiceVal = isFemaleGroup || isSmallCell ? "opt-a" : "opt-b";
        const openText =
          idx === 0
            ? "=SUM(A1)"
            : idx === 1
              ? "+cmd|' /C calc'!A0"
              : "ความคิดเห็นปกติ";

        return {
          id: `resp-${idx + 1}`,
          pseudonym_id: pid,
          status: "APPROVED",
          attempt_number: 1,
          duration_seconds: 30 + idx * 2,
          started_at: "2026-12-30T08:00:00Z",
          submitted_at: "2026-12-30T08:01:00Z",
          response_answers: [
            { question_id: "q-pref", answer_json: choiceVal },
            { question_id: "q-text", answer_json: openText },
          ],
        };
      });

      const dbProfiles = rawPseudonyms.map((pid, idx) => ({
        pseudonym_id: pid,
        gender: idx < 6 ? "female" : "male",
        region: idx < 6 || idx >= 12 ? "bangkok" : "central",
        education_level: "bachelor",
        occupations: ["office_worker"],
        income_range: "15001_30000",
      }));

      const dbVersion = {
        id: "ver-1",
        survey_sections: [
          {
            title: "ส่วนที่ 1 พฤติกรรม",
            sort_order: 0,
            questions: [
              {
                id: "q-pref",
                text: "ช่องทางหลักที่ใช้งาน",
                question_type: "single_choice",
                is_required: true,
                is_screening: false,
                sort_order: 0,
                question_options: [
                  { id: "opt-a", label: "แอปมือถือ", value: "mobile", sort_order: 0 },
                  { id: "opt-b", label: "เว็บไซต์", value: "web", sort_order: 1 },
                ],
              },
              {
                id: "q-text",
                text: "ข้อเสนอแนะเพิ่มเติม",
                question_type: "long_text",
                is_required: false,
                is_screening: false,
                sort_order: 1,
                question_options: [],
              },
            ],
          },
        ],
      };

      getServerMock.mockReturnValue({
        auth: {
          getUser: async () => ({ data: { user: { id: OWNER_ID } }, error: null }),
        },
        from: (table: string) => {
          if (table === "research_projects") {
            const chain = {
              select: () => chain,
              eq: () => chain,
              maybeSingle: async () => ({
                data: {
                  id: PROJECT_ID,
                  title: "งานวิจัยพฤติกรรมผู้บริโภค 2569",
                  owner_id: OWNER_ID,
                },
                error: null,
              }),
            };
            return chain;
          }
          throw new Error(`Unexpected server table: ${table}`);
        },
      });

      getAdminMock.mockReturnValue({
        from: (table: string) => {
          if (table === "surveys") {
            return {
              select: () => ({
                eq: () => ({
                  maybeSingle: async () => ({ data: { id: SURVEY_ID }, error: null }),
                }),
              }),
            };
          }
          if (table === "survey_responses") {
            const chain = {
              select: () => chain,
              eq: () => chain,
              not: () => chain,
              order: async () => ({ data: dbResponses, error: null }),
            };
            return chain;
          }
          if (table === "respondent_profiles") {
            return {
              select: () => ({
                in: async () => ({ data: dbProfiles, error: null }),
              }),
            };
          }
          if (table === "survey_versions") {
            const chain = {
              select: () => chain,
              eq: () => chain,
              order: () => chain,
              limit: () => chain,
              maybeSingle: async () => ({ data: dbVersion, error: null }),
            };
            return chain;
          }
          throw new Error(`Unexpected admin table: ${table}`);
        },
      });

      const res = await exportProjectGet(
        new Request(
          `http://localhost:3000/api/v1/my-surveys/${PROJECT_ID}/export?format=xlsx`,
        ),
        { params: Promise.resolve({ id: PROJECT_ID }) },
      );

      expect(res.status).toBe(200);
      expect(res.headers.get("Content-Type")).toBe(
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      );

      const arrayBuf = await res.arrayBuffer();
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(arrayBuf);

      // 1. All 4 required sheets exist
      const sheetNames = workbook.worksheets.map((ws) => ws.name);
      expect(sheetNames).toEqual([
        "Summary & Quality",
        "Codebook",
        "Responses (De-identified)",
        "Cross-Tab (n>=5 Protected)",
      ]);

      // 2. Verify Responses sheet: formula injection neutralized + project-scoped pseudonym + zero raw PII
      const responsesSheet = workbook.getWorksheet("Responses (De-identified)")!;
      const headerValues: string[] = [];
      responsesSheet.getRow(1).eachCell((cell) => {
        headerValues.push(String(cell.value ?? ""));
      });
      expect(headerValues).toContain("pseudonym_id");
      expect(headerValues).toContain("q_q-text");
      expect(headerValues).not.toContain("email");
      expect(headerValues).not.toContain("full_name");
      expect(headerValues).not.toContain("national_id");
      expect(headerValues).not.toContain("phone");

      const qTextColIdx = headerValues.indexOf("q_q-text") + 1;
      const pseudoColIdx = headerValues.indexOf("pseudonym_id") + 1;
      expect(String(responsesSheet.getRow(2).getCell(qTextColIdx).value)).toBe(
        "'=SUM(A1)",
      );
      expect(String(responsesSheet.getRow(3).getCell(qTextColIdx).value)).toBe(
        "'+cmd|' /C calc'!A0",
      );

      // Pseudonyms are project-scoped (rsp_...) and raw UUID pseudonym_id never leaks
      const exportedPseudo1 = String(
        responsesSheet.getRow(2).getCell(pseudoColIdx).value,
      );
      expect(exportedPseudo1).toMatch(/^rsp_[0-9a-f]{24}$/);
      expect(exportedPseudo1).not.toBe(rawPseudonyms[0]);

      // 3. Verify Codebook sheet contains both questions
      const codebookSheet = workbook.getWorksheet("Codebook")!;
      const codebookDump: string[] = [];
      codebookSheet.eachRow((row) => {
        row.eachCell((cell) => codebookDump.push(String(cell.value ?? "")));
      });
      expect(codebookDump.join(" | ")).toContain("q_q-pref");
      expect(codebookDump.join(" | ")).toContain("mobile = แอปมือถือ");

      // 4. Verify Cross-Tab sheet masks < 5 cells and never leaks raw count 2
      const crossTabSheet = workbook.getWorksheet("Cross-Tab (n>=5 Protected)")!;
      const crossTabCells: string[] = [];
      crossTabSheet.eachRow((row) => {
        row.eachCell((cell) => crossTabCells.push(String(cell.value ?? "")));
      });
      const joinedCrossTab = crossTabCells.join(" || ");
      expect(joinedCrossTab).toContain("< 5 (สงวนสิทธิ์)");
      expect(joinedCrossTab).not.toMatch(/\b2\s*\(/);

      // 5. Verify raw UUID pseudonyms do not appear anywhere across all 4 sheets
      const fullWorkbookText: string[] = [];
      for (const ws of workbook.worksheets) {
        ws.eachRow((row) => {
          row.eachCell((cell) => fullWorkbookText.push(String(cell.value ?? "")));
        });
      }
      const allText = fullWorkbookText.join("\n");
      for (const rawPid of rawPseudonyms) {
        expect(allText).not.toContain(rawPid);
      }
    });
  });
});
