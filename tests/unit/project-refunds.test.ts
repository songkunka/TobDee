import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getServerMock, getAdminMock } = vi.hoisted(() => ({
  getServerMock: vi.fn(),
  getAdminMock: vi.fn(),
}));

vi.mock("@/lib/supabase/v1", () => ({
  createSupabaseServerClient: async () => getServerMock(),
  createSupabaseAdminClient: () => getAdminMock(),
}));

import { POST as adminRefundDecisionPost } from "@/app/api/v1/admin/refunds/[id]/decision/route";
import {
  GET as projectRefundGet,
  POST as projectRefundPost,
} from "@/app/api/v1/my-surveys/[id]/refund/route";
import {
  assertBalancedEntries,
  buildProjectRefundEntries,
} from "@/modules/ledger/service";
import {
  evaluateProjectRefundEligibility,
  IN_FLIGHT_RESPONSE_STATUSES,
} from "@/modules/payment/refunds";

const PROJECT_ID = "11111111-1111-4111-8111-111111111111";
const SURVEY_ID = "22222222-2222-4222-8222-222222222222";
const OWNER_ID = "33333333-3333-4333-8333-333333333333";
const ADMIN_ID = "44444444-4444-4444-8444-444444444444";
const REFUND_ID = "55555555-5555-4555-8555-555555555555";

interface MockRefundRow {
  id: string;
  project_id: string;
  requester_user_id: string;
  amount_satang: number;
  status: string;
  reason: string;
  destination_note: string | null;
  transfer_ref: string | null;
  rejection_reason: string | null;
  decided_by: string | null;
  decided_at: string | null;
  ledger_tx_id: string | null;
  idempotency_key: string;
  created_at: string;
  updated_at: string;
  research_projects?: {
    id: string;
    title: string;
    owner_id: string;
  };
}

function createServerSupabaseMock(opts: {
  userId: string | null;
  ownedProjectIds?: string[];
  roles?: string[];
}) {
  return {
    auth: {
      getUser: async () =>
        opts.userId
          ? { data: { user: { id: opts.userId } }, error: null }
          : { data: { user: null }, error: null },
    },
    from: (table: string) => {
      if (table === "research_projects") {
        const filters: Record<string, unknown> = {};
        const chain = {
          select: () => chain,
          eq: (col: string, val: unknown) => {
            filters[col] = val;
            return chain;
          },
          maybeSingle: async () => {
            const owned = (opts.ownedProjectIds ?? []).includes(
              String(filters.id ?? ""),
            );
            const ownerMatches = String(filters.owner_id ?? "") === opts.userId;
            return {
              data: owned && ownerMatches ? { id: String(filters.id) } : null,
              error: null,
            };
          },
        };
        return chain;
      }

      if (table === "user_roles") {
        const allowedSet = new Set<string>();
        const chain: {
          select: () => typeof chain;
          eq: () => typeof chain;
          in: (_col: string, vals: string[]) => Promise<{
            data: Array<{ role: string }>;
            error: null;
          }>;
        } = {
          select: () => chain,
          eq: () => chain,
          in: async (_col: string, vals: string[]) => {
            vals.forEach((v) => allowedSet.add(v));
            const matched = (opts.roles ?? [])
              .filter((r) => allowedSet.has(r))
              .map((role) => ({ role }));
            return { data: matched, error: null };
          },
        };
        return chain;
      }

      throw new Error(`Unexpected server table: ${table}`);
    },
  };
}

function createAdminSupabaseMock(opts: {
  availableSatang?: number;
  reservedSatang?: number;
  inFlightResponseCount?: number;
  refunds?: MockRefundRow[];
  projectTitle?: string;
  projectOwnerId?: string;
}) {
  const refunds: MockRefundRow[] = (opts.refunds ?? []).map((r) => ({ ...r }));
  const ledgerRpcCalls: Array<{ name: string; params: Record<string, unknown> }> =
    [];
  const auditLogs: Record<string, unknown>[] = [];
  const notifications: Record<string, unknown>[] = [];
  let seq = 1;

  const from = (table: string) => {
    if (table === "project_wallets") {
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: {
                available_satang: opts.availableSatang ?? 0,
                reserved_satang: opts.reservedSatang ?? 0,
              },
              error: null,
            }),
          }),
        }),
      };
    }

    if (table === "surveys") {
      return {
        select: () => ({
          eq: async () => ({
            data: [{ id: SURVEY_ID }],
            error: null,
          }),
        }),
      };
    }

    if (table === "survey_responses") {
      return {
        select: () => ({
          in: () => ({
            in: async () => ({
              count: opts.inFlightResponseCount ?? 0,
              error: null,
            }),
          }),
        }),
      };
    }

    if (table === "project_refund_requests") {
      return {
        select: () => {
          const filters: Array<(r: MockRefundRow) => boolean> = [];
          const chain = {
            eq: (col: string, val: unknown) => {
              filters.push(
                (r) => (r as unknown as Record<string, unknown>)[col] === val,
              );
              return chain;
            },
            order: () => chain,
            limit: async () => ({
              data: refunds.filter((r) => filters.every((fn) => fn(r))),
              error: null,
            }),
            maybeSingle: async () => {
              const found = refunds.find((r) => filters.every((fn) => fn(r)));
              if (!found) return { data: null, error: null };
              return {
                data: {
                  ...found,
                  research_projects: found.research_projects ?? {
                    id: found.project_id,
                    title: opts.projectTitle ?? "โครงการวิจัยตัวอย่าง",
                    owner_id: opts.projectOwnerId ?? OWNER_ID,
                  },
                },
                error: null,
              };
            },
          };
          return chain;
        },
        insert: (row: Record<string, unknown>) => ({
          select: () => ({
            single: async () => {
              const dup = refunds.find(
                (r) => r.idempotency_key === row.idempotency_key,
              );
              if (dup) {
                return {
                  data: null,
                  error: { code: "23505", message: "duplicate" },
                };
              }
              const now = new Date().toISOString();
              const created: MockRefundRow = {
                id: `66666666-6666-4666-8666-66666666660${seq++}`,
                project_id: String(row.project_id),
                requester_user_id: String(row.requester_user_id),
                amount_satang: Number(row.amount_satang),
                status: String(row.status),
                reason: String(row.reason),
                destination_note: row.destination_note
                  ? String(row.destination_note)
                  : null,
                transfer_ref: null,
                rejection_reason: null,
                decided_by: null,
                decided_at: null,
                ledger_tx_id: null,
                idempotency_key: String(row.idempotency_key),
                created_at: now,
                updated_at: now,
              };
              refunds.push(created);
              return { data: created, error: null };
            },
          }),
        }),
        update: (patch: Partial<MockRefundRow>) => {
          const filters: Array<(r: MockRefundRow) => boolean> = [];
          const runUpdate = () => {
            const matched: MockRefundRow[] = [];
            for (let i = 0; i < refunds.length; i += 1) {
              if (filters.every((fn) => fn(refunds[i]))) {
                refunds[i] = { ...refunds[i], ...patch };
                matched.push(refunds[i]);
              }
            }
            return matched;
          };
          const chain: {
            eq: (col: string, val: unknown) => typeof chain;
            select: () => {
              maybeSingle: () => Promise<{
                data: MockRefundRow | null;
                error: null;
              }>;
            };
            then: Promise<{ data: null; error: null }>["then"];
          } = {
            eq: (col: string, val: unknown) => {
              filters.push(
                (r) => (r as unknown as Record<string, unknown>)[col] === val,
              );
              return chain;
            },
            select: () => ({
              maybeSingle: async () => {
                const matched = runUpdate();
                return { data: matched[0] ?? null, error: null };
              },
            }),
            then: (onFulfilled, onRejected) => {
              runUpdate();
              return Promise.resolve({ data: null, error: null }).then(
                onFulfilled,
                onRejected,
              );
            },
          };
          return chain;
        },
      };
    }

    if (table === "audit_logs") {
      return {
        insert: async (entry: Record<string, unknown>) => {
          auditLogs.push(entry);
          return { data: null, error: null };
        },
      };
    }

    if (table === "notifications") {
      return {
        insert: async (entry: Record<string, unknown>) => {
          notifications.push(entry);
          return { data: null, error: null };
        },
      };
    }

    throw new Error(`Unexpected admin table: ${table}`);
  };

  const rpc = async (name: string, params: Record<string, unknown>) => {
    ledgerRpcCalls.push({ name, params });
    return { data: "ledger-tx-refund-001", error: null };
  };

  return {
    admin: { from, rpc },
    refunds,
    ledgerRpcCalls,
    auditLogs,
    notifications,
  };
}

describe("Project Budget Refunds — Policy, Double-Entry Ledger & API Routes", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  describe("evaluateProjectRefundEligibility()", () => {
    it("blocks when availableSatang <= 0", () => {
      const res = evaluateProjectRefundEligibility({
        availableSatang: 0,
        reservedSatang: 50_000,
        inFlightResponseCount: 0,
        openRefundCount: 0,
      });
      expect(res).toEqual({
        eligible: false,
        maxRefundableSatang: 0,
        blockingReasons: ["no_refundable_balance"],
      });
    });

    it("blocks when inFlightResponseCount > 0", () => {
      expect(IN_FLIGHT_RESPONSE_STATUSES).toContain("SUBMITTED");
      expect(IN_FLIGHT_RESPONSE_STATUSES).toContain("APPEAL_OPEN");

      const res = evaluateProjectRefundEligibility({
        availableSatang: 100_000,
        reservedSatang: 20_000,
        inFlightResponseCount: 2,
        openRefundCount: 0,
        requestedAmountSatang: 100_000,
      });
      expect(res.eligible).toBe(false);
      expect(res.maxRefundableSatang).toBe(0);
      expect(res.blockingReasons).toContain("in_flight_responses_exist");
    });

    it("blocks when openRefundCount > 0", () => {
      const res = evaluateProjectRefundEligibility({
        availableSatang: 100_000,
        reservedSatang: 0,
        inFlightResponseCount: 0,
        openRefundCount: 1,
        requestedAmountSatang: 50_000,
      });
      expect(res.eligible).toBe(false);
      expect(res.maxRefundableSatang).toBe(0);
      expect(res.blockingReasons).toContain("active_refund_request_in_progress");
    });

    it("blocks invalid or over-balance requestedAmountSatang", () => {
      const over = evaluateProjectRefundEligibility({
        availableSatang: 50_000,
        reservedSatang: 0,
        inFlightResponseCount: 0,
        openRefundCount: 0,
        requestedAmountSatang: 50_001,
      });
      expect(over.eligible).toBe(false);
      expect(over.blockingReasons).toEqual(["invalid_refund_amount"]);

      const zero = evaluateProjectRefundEligibility({
        availableSatang: 50_000,
        reservedSatang: 0,
        inFlightResponseCount: 0,
        openRefundCount: 0,
        requestedAmountSatang: 0,
      });
      expect(zero.eligible).toBe(false);
      expect(zero.blockingReasons).toEqual(["invalid_refund_amount"]);

      const fractional = evaluateProjectRefundEligibility({
        availableSatang: 50_000,
        reservedSatang: 0,
        inFlightResponseCount: 0,
        openRefundCount: 0,
        requestedAmountSatang: 123.45,
      });
      expect(fractional.eligible).toBe(false);
      expect(fractional.blockingReasons).toEqual(["invalid_refund_amount"]);
    });

    it("allows valid refund amount on clean project with available balance", () => {
      const res = evaluateProjectRefundEligibility({
        availableSatang: 85_000,
        reservedSatang: 0,
        inFlightResponseCount: 0,
        openRefundCount: 0,
        requestedAmountSatang: 85_000,
      });
      expect(res).toEqual({
        eligible: true,
        maxRefundableSatang: 85_000,
        blockingReasons: [],
      });
    });
  });

  describe("buildProjectRefundEntries()", () => {
    it("produces balanced DEBIT project_available and CREDIT external_clearing entries", () => {
      const entries = buildProjectRefundEntries(
        PROJECT_ID,
        75_000,
        "stripe_thailand",
      );
      expect(() => assertBalancedEntries(entries)).not.toThrow();
      expect(entries).toEqual([
        {
          account_type: "project_available",
          owner_type: "project",
          owner_id: PROJECT_ID,
          direction: "DEBIT",
          amount_satang: 75_000,
        },
        {
          account_type: "external_clearing",
          owner_type: "external",
          owner_id: "stripe_thailand",
          direction: "CREDIT",
          amount_satang: 75_000,
        },
      ]);

      expect(() => buildProjectRefundEntries(PROJECT_ID, 0)).toThrow();
      expect(() => buildProjectRefundEntries(PROJECT_ID, -100)).toThrow();
    });
  });

  describe("GET & POST /api/v1/my-surveys/[id]/refund", () => {
    it("returns 401 when unauthenticated", async () => {
      getServerMock.mockReturnValue(createServerSupabaseMock({ userId: null }));
      getAdminMock.mockReturnValue(createAdminSupabaseMock({}).admin);

      const res = await projectRefundPost(
        new Request(`http://localhost:3000/api/v1/my-surveys/${PROJECT_ID}/refund`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": "ref-001",
          },
          body: JSON.stringify({
            amount_satang: 50_000,
            reason: "ปิดโครงการวิจัยก่อนกำหนด",
          }),
        }),
        { params: Promise.resolve({ id: PROJECT_ID }) },
      );

      expect(res.status).toBe(401);
    });

    it("returns 400 when Idempotency-Key header is missing", async () => {
      getServerMock.mockReturnValue(
        createServerSupabaseMock({
          userId: OWNER_ID,
          ownedProjectIds: [PROJECT_ID],
        }),
      );
      getAdminMock.mockReturnValue(
        createAdminSupabaseMock({ availableSatang: 100_000 }).admin,
      );

      const res = await projectRefundPost(
        new Request(`http://localhost:3000/api/v1/my-surveys/${PROJECT_ID}/refund`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            amount_satang: 50_000,
            reason: "ปิดโครงการวิจัยก่อนกำหนด",
          }),
        }),
        { params: Promise.resolve({ id: PROJECT_ID }) },
      );

      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.error?.details?.reason).toBe("idempotency_key_header_required");
    });

    it("blocks refund creation when in-flight responses exist", async () => {
      getServerMock.mockReturnValue(
        createServerSupabaseMock({
          userId: OWNER_ID,
          ownedProjectIds: [PROJECT_ID],
        }),
      );
      const mock = createAdminSupabaseMock({
        availableSatang: 100_000,
        inFlightResponseCount: 3,
      });
      getAdminMock.mockReturnValue(mock.admin);

      const res = await projectRefundPost(
        new Request(`http://localhost:3000/api/v1/my-surveys/${PROJECT_ID}/refund`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": "ref-inflight-1",
          },
          body: JSON.stringify({
            amount_satang: 50_000,
            reason: "ปิดโครงการแล้วต้องการขอคืนงบคงเหลือ",
          }),
        }),
        { params: Promise.resolve({ id: PROJECT_ID }) },
      );

      expect([409, 422]).toContain(res.status);
      const json = await res.json();
      expect(json.ok).toBe(false);
      expect(json.error?.details?.blockingReasons).toContain(
        "in_flight_responses_exist",
      );
      expect(mock.refunds).toHaveLength(0);
    });

    it("creates a REQUESTED refund (201) on eligible project and supports GET & idempotent replay", async () => {
      getServerMock.mockReturnValue(
        createServerSupabaseMock({
          userId: OWNER_ID,
          ownedProjectIds: [PROJECT_ID],
        }),
      );
      const mock = createAdminSupabaseMock({
        availableSatang: 120_000,
        reservedSatang: 0,
        inFlightResponseCount: 0,
      });
      getAdminMock.mockReturnValue(mock.admin);

      const postRes = await projectRefundPost(
        new Request(`http://localhost:3000/api/v1/my-surveys/${PROJECT_ID}/refund`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": "ref-ok-1",
          },
          body: JSON.stringify({
            amount_satang: 80_000,
            reason: "เก็บข้อมูลครบตามเป้าหมายแล้ว ขอคืนงบคงเหลือ",
            destination_note: "บัญชีธนาคารต้นทางของโครงการ",
          }),
        }),
        { params: Promise.resolve({ id: PROJECT_ID }) },
      );

      expect(postRes.status).toBe(201);
      const postJson = await postRes.json();
      expect(postJson.ok).toBe(true);
      expect(postJson.data.request).toMatchObject({
        projectId: PROJECT_ID,
        requesterUserId: OWNER_ID,
        amountSatang: 80_000,
        status: "REQUESTED",
      });
      expect(mock.auditLogs).toHaveLength(1);

      // Replay with same Idempotency-Key -> 200 replayed: true
      const replayRes = await projectRefundPost(
        new Request(`http://localhost:3000/api/v1/my-surveys/${PROJECT_ID}/refund`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": "ref-ok-1",
          },
          body: JSON.stringify({
            amount_satang: 80_000,
            reason: "เก็บข้อมูลครบตามเป้าหมายแล้ว ขอคืนงบคงเหลือ",
          }),
        }),
        { params: Promise.resolve({ id: PROJECT_ID }) },
      );
      expect(replayRes.status).toBe(200);
      const replayJson = await replayRes.json();
      expect(replayJson.data.replayed).toBe(true);

      // GET shows open refund request blocking additional requests
      const getRes = await projectRefundGet(
        new Request(`http://localhost:3000/api/v1/my-surveys/${PROJECT_ID}/refund`),
        { params: Promise.resolve({ id: PROJECT_ID }) },
      );
      expect(getRes.status).toBe(200);
      const getJson = await getRes.json();
      expect(getJson.data.requests).toHaveLength(1);
      expect(getJson.data.eligibility.blockingReasons).toContain(
        "active_refund_request_in_progress",
      );
    });
  });

  describe("POST /api/v1/admin/refunds/[id]/decision", () => {
    const baseRefund: MockRefundRow = {
      id: REFUND_ID,
      project_id: PROJECT_ID,
      requester_user_id: OWNER_ID,
      amount_satang: 60_000,
      status: "REQUESTED",
      reason: "ปิดโครงการวิจัยแล้ว",
      destination_note: "PromptPay องค์กร",
      transfer_ref: null,
      rejection_reason: null,
      decided_by: null,
      decided_at: null,
      ledger_tx_id: null,
      idempotency_key: `${PROJECT_ID}:ref-1`,
      created_at: "2026-12-30T10:00:00Z",
      updated_at: "2026-12-30T10:00:00Z",
    };

    it("returns 403 for users without admin or finance_operator role", async () => {
      getServerMock.mockReturnValue(
        createServerSupabaseMock({ userId: ADMIN_ID, roles: ["respondent"] }),
      );
      getAdminMock.mockReturnValue(
        createAdminSupabaseMock({ refunds: [baseRefund] }).admin,
      );

      const res = await adminRefundDecisionPost(
        new Request(
          `http://localhost:3000/api/v1/admin/refunds/${REFUND_ID}/decision`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "approve" }),
          },
        ),
        { params: Promise.resolve({ id: REFUND_ID }) },
      );
      expect(res.status).toBe(403);
    });

    it("returns 403 Conflict-of-Interest when actor decides their own refund request", async () => {
      getServerMock.mockReturnValue(
        createServerSupabaseMock({ userId: OWNER_ID, roles: ["admin"] }),
      );
      getAdminMock.mockReturnValue(
        createAdminSupabaseMock({
          refunds: [baseRefund],
          projectOwnerId: OWNER_ID,
        }).admin,
      );

      const res = await adminRefundDecisionPost(
        new Request(
          `http://localhost:3000/api/v1/admin/refunds/${REFUND_ID}/decision`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "complete",
              transfer_ref: "TRF-SELF-001",
            }),
          },
        ),
        { params: Promise.resolve({ id: REFUND_ID }) },
      );

      expect(res.status).toBe(403);
      const json = await res.json();
      expect(json.error?.details?.reason).toBe("cannot_decide_own_refund");
    });

    it("completes refund by posting balanced double-entry REFUND with transfer_ref", async () => {
      getServerMock.mockReturnValue(
        createServerSupabaseMock({
          userId: ADMIN_ID,
          roles: ["finance_operator"],
        }),
      );
      const mock = createAdminSupabaseMock({
        refunds: [baseRefund],
        inFlightResponseCount: 0,
      });
      getAdminMock.mockReturnValue(mock.admin);

      // Missing transfer_ref -> 400
      const missingRefRes = await adminRefundDecisionPost(
        new Request(
          `http://localhost:3000/api/v1/admin/refunds/${REFUND_ID}/decision`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "complete" }),
          },
        ),
        { params: Promise.resolve({ id: REFUND_ID }) },
      );
      expect(missingRefRes.status).toBe(400);

      // Valid complete -> 200 & double-entry REFUND posted
      const completeRes = await adminRefundDecisionPost(
        new Request(
          `http://localhost:3000/api/v1/admin/refunds/${REFUND_ID}/decision`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "complete",
              transfer_ref: "TRF-KBANK-20261230-01",
            }),
          },
        ),
        { params: Promise.resolve({ id: REFUND_ID }) },
      );
      expect(completeRes.status).toBe(200);
      const json = await completeRes.json();
      expect(json.ok).toBe(true);
      expect(json.data).toEqual({
        refundId: REFUND_ID,
        projectId: PROJECT_ID,
        status: "COMPLETED",
        ledgerTxId: "ledger-tx-refund-001",
      });

      expect(mock.ledgerRpcCalls).toHaveLength(1);
      expect(mock.ledgerRpcCalls[0].params).toMatchObject({
        p_idempotency_key: `refund:${REFUND_ID}`,
        p_tx_type: "REFUND",
        p_reference_type: "project_refund_requests",
        p_reference_id: REFUND_ID,
      });
      const entries = mock.ledgerRpcCalls[0].params.p_entries as Array<{
        account_type: string;
        direction: string;
        amount_satang: number;
      }>;
      expect(entries).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            account_type: "project_available",
            direction: "DEBIT",
            amount_satang: 60_000,
          }),
          expect.objectContaining({
            account_type: "external_clearing",
            direction: "CREDIT",
            amount_satang: 60_000,
          }),
        ]),
      );
      expect(mock.auditLogs).toHaveLength(1);
      expect(mock.notifications).toHaveLength(1);
    });

    it("requires rejection_reason when action is reject and transitions to REJECTED", async () => {
      getServerMock.mockReturnValue(
        createServerSupabaseMock({ userId: ADMIN_ID, roles: ["admin"] }),
      );
      const mock = createAdminSupabaseMock({ refunds: [baseRefund] });
      getAdminMock.mockReturnValue(mock.admin);

      // Missing rejection_reason -> 400
      const badRejectRes = await adminRefundDecisionPost(
        new Request(
          `http://localhost:3000/api/v1/admin/refunds/${REFUND_ID}/decision`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "reject" }),
          },
        ),
        { params: Promise.resolve({ id: REFUND_ID }) },
      );
      expect(badRejectRes.status).toBe(400);

      // Valid reject -> 200
      const okRejectRes = await adminRefundDecisionPost(
        new Request(
          `http://localhost:3000/api/v1/admin/refunds/${REFUND_ID}/decision`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "reject",
              rejection_reason: "ข้อมูลบัญชีรับโอนคืนไม่ตรงกับผู้ถือโครงการ",
            }),
          },
        ),
        { params: Promise.resolve({ id: REFUND_ID }) },
      );
      expect(okRejectRes.status).toBe(200);
      const json = await okRejectRes.json();
      expect(json.data).toEqual({
        refundId: REFUND_ID,
        projectId: PROJECT_ID,
        status: "REJECTED",
        ledgerTxId: null,
      });
      expect(mock.refunds[0].rejection_reason).toBe(
        "ข้อมูลบัญชีรับโอนคืนไม่ตรงกับผู้ถือโครงการ",
      );
      expect(mock.ledgerRpcCalls).toHaveLength(0);
      expect(mock.notifications).toHaveLength(1);
    });
  });
});
