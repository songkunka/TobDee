import { beforeEach, describe, expect, it, vi } from "vitest";
import { sanitizeNextPath } from "@/lib/routing";
import {
  criteriaSchema,
  evaluateTargetingMatch,
  normalizeTargetCriteria,
  summarizeTargetCriteria,
  summarizeTargetCriteriaGroups,
  type RespondentTargetingProfile,
} from "@/modules/surveys/targeting";

const { from, rpc, getUser, postLedger } = vi.hoisted(() => ({
  from: vi.fn(),
  rpc: vi.fn(),
  getUser: vi.fn(),
  postLedger: vi.fn(),
}));

vi.mock("@/lib/supabase/v1", () => ({
  createSupabaseServerClient: () => ({ auth: { getUser }, from }),
  createSupabaseAdminClient: () => ({ from, rpc }),
}));
vi.mock("@/modules/audit/service", () => ({ recordAuditLog: vi.fn() }));
vi.mock("@/modules/ledger/service", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/modules/ledger/service")>();
  return {
    ...actual,
    postLedgerTransaction: postLedger,
  };
});

import { POST as changeStatus } from "@/app/api/v1/my-surveys/[id]/status/route";

describe("Phase 2 Collector Value — Multi-Attribute Targeting Engine", () => {
  const fullProfile: RespondentTargetingProfile = {
    birth_year: 1998, // age 28 in 2026
    gender: "female",
    province: "pathum_thani",
    region: "bangkok_metro",
    education_level: "bachelor",
    occupations: ["employee", "freelancer"],
    income_range: "20001_35000",
    interests: ["technology", "finance", "food"],
  };

  it("validates all targeting attributes and rejects invalid ranges or codes", () => {
    const valid = criteriaSchema.safeParse({
      genders: ["female", "male"],
      provinces: ["bangkok", "pathum_thani"],
      regions: ["bangkok_metro", "central"],
      age_min: 20,
      age_max: 35,
      income_ranges: ["20001_35000", "35001_50000"],
      education_levels: ["bachelor", "master"],
      occupations: ["employee"],
      interests: ["technology", "finance"],
    });
    expect(valid.success).toBe(true);

    // Rejects age_min > age_max
    expect(
      criteriaSchema.safeParse({ age_min: 40, age_max: 25 }).success,
    ).toBe(false);

    // Rejects age below 20 (boundary: 19 rejected, 20 accepted)
    expect(criteriaSchema.safeParse({ age_min: 17 }).success).toBe(false);
    expect(criteriaSchema.safeParse({ age_min: 18 }).success).toBe(false);
    expect(criteriaSchema.safeParse({ age_min: 19 }).success).toBe(false);
    expect(criteriaSchema.safeParse({ age_max: 19 }).success).toBe(false);
    expect(criteriaSchema.safeParse({ age_min: 20 }).success).toBe(true);

    // Rejects unknown attribute values and unknown keys
    expect(
      criteriaSchema.safeParse({ income_ranges: ["billionaire"] }).success,
    ).toBe(false);
    expect(
      criteriaSchema.safeParse({ unknown_key: "x" }).success,
    ).toBe(false);
  });

  it("normalizes empty arrays to clean empty object", () => {
    expect(
      normalizeTargetCriteria({
        genders: [],
        provinces: [],
        regions: [],
        income_ranges: [],
        education_levels: [],
        occupations: [],
        interests: [],
      }),
    ).toEqual({});
  });

  it("matches respondent profile across all 8 dimensions and identifies unmet criteria", () => {
    const pass = evaluateTargetingMatch(
      fullProfile,
      {
        genders: ["female"],
        provinces: ["pathum_thani", "bangkok"],
        regions: ["bangkok_metro"],
        age_min: 25,
        age_max: 35,
        education_levels: ["bachelor"],
        occupations: ["freelancer"],
        income_ranges: ["20001_35000"],
        interests: ["finance", "gaming"],
      },
      2026,
    );
    expect(pass.eligible).toBe(true);
    expect(pass.unmetCriteria).toEqual([]);

    // Derives region from province even if stored region is null
    const derivedRegion = evaluateTargetingMatch(
      { ...fullProfile, region: null, province: "chiang_mai" },
      { regions: ["north"] },
      2026,
    );
    expect(derivedRegion.eligible).toBe(true);

    // Fails when age, income, occupation, or interest mismatch
    const fail = evaluateTargetingMatch(
      fullProfile,
      {
        age_min: 30,
        income_ranges: ["over_100000"],
        occupations: ["retired"],
        interests: ["automotive"],
      },
      2026,
    );
    expect(fail.eligible).toBe(false);
    expect(fail.unmetCriteria).toEqual(["age", "income", "occupation", "interest"]);
  });

  it("formats concise Thai targeting summary chips and structured category rows", () => {
    const sample = {
      age_min: 22,
      age_max: 35,
      genders: ["female"],
      regions: ["bangkok_metro", "north"],
      income_ranges: ["20001_35000"],
    };
    const chips = summarizeTargetCriteria(sample);
    expect(chips).toContain("อายุ 22–35 ปี");
    expect(chips).toContain("เพศ: หญิง");
    expect(chips.some((c) => c.includes("กรุงเทพฯ และปริมณฑล"))).toBe(true);
    expect(chips.some((c) => c.includes("20,001 – 35,000"))).toBe(true);

    const groups = summarizeTargetCriteriaGroups(sample);
    expect(groups.map((g) => g.label)).toEqual(["อายุ", "เพศ", "ภูมิภาค", "รายได้"]);
    expect(groups[0].values).toEqual(["22–35 ปี"]);
    expect(groups[2].values).toHaveLength(2);
  });
});

describe("Phase 2 Collector Value — Full-Screen Survey Route Sanitization", () => {
  it("allows valid /surveys/<uuid> paths and rejects non-UUID or external redirects", () => {
    const id = "91d0a9c8-ca26-4a40-a9d5-ff909e11900f";
    expect(sanitizeNextPath(`/surveys/${id}`)).toBe(`/surveys/${id}`);
    expect(sanitizeNextPath("/surveys/not-a-uuid")).toBe("/dashboard");
    expect(sanitizeNextPath(`/surveys/${id}/../../admin`)).toBe("/dashboard");
  });
});

describe("Phase 2 Collector Value — Pause / Resume / Close Project API", () => {
  const projectId = "91d0a9c8-ca26-4a40-a9d5-ff909e11900f";
  const surveyId = "ec93fcaf-8fc1-427c-b237-b6c02db1a08a";
  const context = { params: Promise.resolve({ id: projectId }) };
  const makeReq = (body: unknown) =>
    new Request(`http://localhost/api/v1/my-surveys/${projectId}/status`, {
      method: "POST",
      body: JSON.stringify(body),
    });

  let mockState: Record<string, unknown>;

  beforeEach(() => {
    vi.resetAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: "owner-1" } } });
    rpc.mockResolvedValue({ data: 0, error: null });
    postLedger.mockResolvedValue("tx-close-release");
    mockState = {
      research_projects: {
        id: projectId,
        owner_id: "owner-1",
        status: "PUBLISHED",
        requires_ethics_approval: false,
        closed_at: null,
      },
      project_wallets: { reserved_satang: 5000 },
      surveys: { id: surveyId },
      survey_responses: [
        // 1 unsettled response worth 1350 satang => releasable should be 3650 satang
        {
          id: "resp-1",
          survey_versions: { total_cost_per_response_satang: 1350 },
        },
      ],
    };

    from.mockImplementation((table: string) => {
      const chain: Record<string, unknown> = {
        select: vi.fn().mockReturnThis(),
        update: vi.fn().mockImplementation((patch: Record<string, unknown>) => {
          if (table === "research_projects") {
            mockState.research_projects_updated = {
              id: projectId,
              status: patch.status,
              closed_at: patch.closed_at ?? null,
            };
          }
          return chain;
        }),
        eq: vi.fn().mockReturnThis(),
        in: vi.fn().mockImplementation(() =>
          Promise.resolve({ data: mockState[table] ?? [], error: null }),
        ),
        maybeSingle: vi.fn().mockImplementation(() => {
          if (table === "research_projects" && mockState.research_projects_updated) {
            const val = mockState.research_projects_updated;
            mockState.research_projects_updated = undefined;
            return Promise.resolve({ data: val, error: null });
          }
          return Promise.resolve({ data: mockState[table] ?? null, error: null });
        }),
      };
      return chain;
    });
  });

  it("allows owner to pause PUBLISHED project and resume PAUSED project", async () => {
    const pauseRes = await changeStatus(makeReq({ action: "pause" }), context);
    expect(pauseRes.status).toBe(200);
    expect((await pauseRes.json()).data.status).toBe("PAUSED");
    expect(postLedger).not.toHaveBeenCalled();

    mockState.research_projects = {
      id: projectId,
      owner_id: "owner-1",
      status: "PAUSED",
      requires_ethics_approval: false,
    };
    const resumeRes = await changeStatus(makeReq({ action: "resume" }), context);
    expect(resumeRes.status).toBe(200);
    expect((await resumeRes.json()).data.status).toBe("PUBLISHED");
  });

  it("releases only unused reserved satang above in-flight responses when closing", async () => {
    const closeRes = await changeStatus(makeReq({ action: "close" }), context);
    expect(closeRes.status).toBe(200);
    const json = await closeRes.json();
    expect(json.data.status).toBe("CLOSED");
    expect(json.data.releasedSatang).toBe(3650);
    expect(postLedger).toHaveBeenCalledTimes(1);
    expect(postLedger).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        idempotencyKey: `close-release:${projectId}`,
        txType: "RESERVE_RELEASED",
      }),
    );
  });

  it("rejects invalid transitions such as pausing a DRAFT or reopening CLOSED", async () => {
    mockState.research_projects = {
      id: projectId,
      owner_id: "owner-1",
      status: "DRAFT",
      requires_ethics_approval: false,
    };
    expect((await changeStatus(makeReq({ action: "pause" }), context)).status).toBe(409);

    mockState.research_projects = {
      id: projectId,
      owner_id: "owner-1",
      status: "CLOSED",
      requires_ethics_approval: false,
    };
    expect((await changeStatus(makeReq({ action: "resume" }), context)).status).toBe(409);
  });
});
