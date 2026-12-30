import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import { BACK_OFFICE_ROLES, hasAnyRole } from "@/lib/security/rbac";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/v1";
import { isMissingRelationError } from "@/modules/payment/refunds";

export async function GET() {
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

  const { data: roleRows } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id);

  const roles = (roleRows ?? []).map((r) => String(r.role));
  if (!hasAnyRole(roles, BACK_OFFICE_ROLES)) {
    return apiError(ERROR_CODES.FORBIDDEN, 403);
  }

  const capabilities = {
    projects: roles.includes("admin"),
    ethicsDocs: roles.includes("admin") || roles.includes("ethics_reviewer"),
    responses: roles.includes("admin"),
    withdrawals: roles.includes("admin") || roles.includes("finance_operator"),
    refunds: roles.includes("admin") || roles.includes("finance_operator"),
    erasureRequests: roles.includes("admin"),
    lifecycleTrigger: roles.includes("admin"),
  };

  const [projectsRes, ethicsRes, responsesRes, withdrawalsRes, erasureRes, refundsRes] =
    await Promise.all([
      capabilities.projects
        ? adminClient
            .from("research_projects")
            .select(
              "id, owner_id, title, category, status, risk_level, requires_ethics_approval, created_at, updated_at, surveys(id, survey_versions(id, version_number, status, is_locked, reward_satang_snapshot, platform_fee_satang_snapshot, total_cost_per_response_satang, quotas(target_count), survey_sections(questions(id))))",
            )
            .in("status", ["ADMIN_REVIEW", "DOCUMENT_REVIEW", "WAITING_FOR_DOCUMENTS"])
            .order("updated_at", { ascending: true })
            .limit(100)
        : Promise.resolve({ data: [], error: null }),
      capabilities.ethicsDocs
        ? adminClient
            .from("ethics_documents")
            .select(
              "id, project_id, doc_type, institution, reference_number, approval_date, expiry_date, approved_version_id, mime_type, size_bytes, uploaded_by, status, created_at, research_projects(id, title, category, status, owner_id)",
            )
            .eq("status", "UPLOADED")
            .order("created_at", { ascending: true })
            .limit(100)
        : Promise.resolve({ data: [], error: null }),
      capabilities.responses
        ? adminClient
            .from("survey_responses")
            .select(
              "id, survey_id, survey_version_id, status, duration_seconds, submitted_at, appeal_deadline_at, updated_at, survey_versions(reward_satang_snapshot), surveys(id, project_id, research_projects(id, title, owner_id)), quality_flags(id, reason_code, severity, raised_by, metadata_json, status, created_at), appeals(id, statement, status, created_at), response_answers(question_id, answer_json)",
            )
            .in("status", ["UNDER_REVIEW", "APPEAL_OPEN"])
            .order("updated_at", { ascending: true })
            .limit(100)
        : Promise.resolve({ data: [], error: null }),
      capabilities.withdrawals
        ? adminClient
            .from("withdrawal_requests")
            .select(
              "id, user_id, amount_satang, fee_satang, status, idempotency_key, failure_reason, created_at, updated_at",
            )
            .in("status", ["REQUESTED", "RISK_CHECK", "PROCESSING"])
            .order("created_at", { ascending: true })
            .limit(100)
        : Promise.resolve({ data: [], error: null }),
      capabilities.erasureRequests
        ? adminClient
            .from("erasure_requests")
            .select(
              "id, user_id, status, blocking_reasons, notes, created_at, updated_at",
            )
            .in("status", ["REQUESTED", "PENDING_OBLIGATIONS", "IN_PROGRESS"])
            .order("created_at", { ascending: true })
            .limit(100)
        : Promise.resolve({ data: [], error: null }),
      capabilities.refunds
        ? adminClient
            .from("project_refund_requests")
            .select(
              "id, project_id, requester_user_id, amount_satang, status, reason, destination_note, transfer_ref, rejection_reason, created_at, updated_at, research_projects(id, title, status, owner_id)",
            )
            .in("status", ["REQUESTED", "APPROVED", "PROCESSING"])
            .order("created_at", { ascending: true })
            .limit(100)
            .then((res) => {
              if (res.error && isMissingRelationError(res.error)) {
                return { data: [], error: null };
              }
              return res;
            })
        : Promise.resolve({ data: [], error: null }),
    ]);

  // Batch resolve display names from public.users
  const userIds = new Set<string>();
  for (const p of projectsRes.data ?? []) {
    if (typeof p.owner_id === "string") userIds.add(p.owner_id);
  }
  for (const d of ethicsRes.data ?? []) {
    if (typeof d.uploaded_by === "string") userIds.add(d.uploaded_by);
  }
  for (const w of withdrawalsRes.data ?? []) {
    if (typeof w.user_id === "string") userIds.add(w.user_id);
  }
  for (const e of erasureRes.data ?? []) {
    if (typeof e.user_id === "string") userIds.add(e.user_id);
  }
  for (const rf of refundsRes.data ?? []) {
    if (typeof rf.requester_user_id === "string") {
      userIds.add(rf.requester_user_id);
    }
  }

  const userNameMap = new Map<string, string>();
  if (userIds.size > 0) {
    const { data: userRows } = await adminClient
      .from("users")
      .select("id, display_name")
      .in("id", Array.from(userIds));
    for (const row of userRows ?? []) {
      userNameMap.set(String(row.id), String(row.display_name ?? "ผู้ใช้งาน"));
    }
  }

  // Batch resolve question labels for flagged/appealed responses
  const responseVersionIds = Array.from(
    new Set(
      (responsesRes.data ?? [])
        .map((r) => (typeof r.survey_version_id === "string" ? r.survey_version_id : null))
        .filter((id): id is string => Boolean(id)),
    ),
  );
  const questionLabelMap = new Map<string, { text: string; options: Record<string, string> }>();
  if (responseVersionIds.length > 0) {
    const { data: sectionRows } = await adminClient
      .from("survey_sections")
      .select("questions(id, text, question_options(id, label, value))")
      .in("survey_version_id", responseVersionIds);
    for (const sec of sectionRows ?? []) {
      const qs = Array.isArray(sec.questions) ? sec.questions : [];
      for (const q of qs) {
        const opts: Record<string, string> = {};
        const rawOpts = Array.isArray(q.question_options) ? q.question_options : [];
        for (const o of rawOpts) {
          opts[String(o.id)] = String(o.label);
          opts[String(o.value)] = String(o.label);
        }
        questionLabelMap.set(String(q.id), { text: String(q.text), options: opts });
      }
    }
  }

  const projects = (projectsRes.data ?? []).map((p) => {
    const surveyRel = Array.isArray(p.surveys) ? p.surveys[0] : p.surveys;
    const versions = Array.isArray(surveyRel?.survey_versions)
      ? surveyRel.survey_versions
      : [];
    const latest = [...versions].sort(
      (a, b) => Number(b.version_number ?? 0) - Number(a.version_number ?? 0),
    )[0];
    const quotas = (Array.isArray(latest?.quotas) ? latest.quotas : []) as Array<{
      target_count?: unknown;
    }>;
    const totalTarget = quotas.reduce(
      (sum: number, q) => sum + Number(q.target_count ?? 0),
      0,
    );
    const sections = (
      Array.isArray(latest?.survey_sections) ? latest.survey_sections : []
    ) as Array<{ questions?: unknown }>;
    const questionCount = sections.reduce(
      (sum: number, s) => sum + (Array.isArray(s.questions) ? s.questions.length : 0),
      0,
    );

    return {
      id: String(p.id),
      ownerId: String(p.owner_id),
      ownerName: userNameMap.get(String(p.owner_id)) ?? "ผู้ใช้งาน",
      isOwnProject: String(p.owner_id) === user.id,
      title: String(p.title),
      category: String(p.category),
      status: String(p.status),
      riskLevel: String(p.risk_level ?? "unassessed"),
      requiresEthicsApproval: Boolean(p.requires_ethics_approval),
      updatedAt: String(p.updated_at),
      latestVersionId: latest ? String(latest.id) : null,
      latestVersionNumber: latest ? Number(latest.version_number ?? 1) : null,
      latestVersionStatus: latest ? String(latest.status) : null,
      latestVersionLocked: latest ? Boolean(latest.is_locked) : false,
      rewardSatang: latest ? Number(latest.reward_satang_snapshot ?? 0) : 0,
      totalTarget,
      questionCount,
    };
  });

  const ethicsDocs = (ethicsRes.data ?? []).map((d) => {
    const proj = Array.isArray(d.research_projects)
      ? d.research_projects[0]
      : d.research_projects;
    return {
      id: String(d.id),
      projectId: String(d.project_id),
      projectTitle: String(proj?.title ?? "โครงการวิจัย"),
      projectCategory: String(proj?.category ?? ""),
      projectStatus: String(proj?.status ?? ""),
      docType: String(d.doc_type),
      institution: d.institution ? String(d.institution) : null,
      referenceNumber: d.reference_number ? String(d.reference_number) : null,
      approvalDate: d.approval_date ? String(d.approval_date) : null,
      expiryDate: d.expiry_date ? String(d.expiry_date) : null,
      mimeType: String(d.mime_type),
      sizeBytes: Number(d.size_bytes ?? 0),
      uploadedByName: userNameMap.get(String(d.uploaded_by)) ?? "ผู้ใช้งาน",
      isOwnUpload:
        String(d.uploaded_by) === user.id || String(proj?.owner_id ?? "") === user.id,
      status: String(d.status),
      createdAt: String(d.created_at),
    };
  });

  const responses = (responsesRes.data ?? []).map((r) => {
    const versionRel = Array.isArray(r.survey_versions)
      ? r.survey_versions[0]
      : r.survey_versions;
    const surveyRel = Array.isArray(r.surveys) ? r.surveys[0] : r.surveys;
    const rawProj = surveyRel?.research_projects;
    const proj = Array.isArray(rawProj) ? rawProj[0] : rawProj;

    const flags = Array.isArray(r.quality_flags)
      ? r.quality_flags.map((f) => {
          const meta =
            f.metadata_json && typeof f.metadata_json === "object"
              ? (f.metadata_json as Record<string, unknown>)
              : {};
          return {
            id: String(f.id),
            reasonCode: String(f.reason_code),
            raisedBy: String(f.raised_by),
            note: typeof meta.note === "string" ? meta.note : null,
            status: String(f.status),
            createdAt: String(f.created_at),
          };
        })
      : [];

    const appeals = Array.isArray(r.appeals)
      ? r.appeals.map((a) => ({
          id: String(a.id),
          statement: String(a.statement),
          status: String(a.status),
          createdAt: String(a.created_at),
        }))
      : [];

    const answers = Array.isArray(r.response_answers)
      ? r.response_answers.map((ans) => {
          const meta = questionLabelMap.get(String(ans.question_id));
          const val = ans.answer_json;
          let display = "ไม่ได้ตอบ";
          if (val !== null && val !== undefined && val !== "") {
            const mapOpt = (raw: string) => meta?.options[raw] ?? raw;
            if (Array.isArray(val)) {
              display = val.map((v) => mapOpt(String(v))).join(", ") || "ไม่ได้ตอบ";
            } else if (typeof val === "boolean") {
              display = val ? "ใช่" : "ไม่ใช่";
            } else if (typeof val === "object") {
              display = JSON.stringify(val);
            } else {
              const s = String(val);
              display = s === "yes" ? "ใช่" : s === "no" ? "ไม่ใช่" : mapOpt(s);
            }
          }
          return {
            questionId: String(ans.question_id),
            questionText: meta?.text ?? "คำถาม",
            answerDisplay: display,
          };
        })
      : [];

    return {
      id: String(r.id),
      projectId: proj ? String(proj.id) : null,
      projectTitle: String(proj?.title ?? "โครงการวิจัย"),
      isOwnProject: String(proj?.owner_id ?? "") === user.id,
      status: String(r.status),
      durationSeconds:
        typeof r.duration_seconds === "number" ? r.duration_seconds : null,
      submittedAt: r.submitted_at ? String(r.submitted_at) : null,
      appealDeadlineAt: r.appeal_deadline_at ? String(r.appeal_deadline_at) : null,
      rewardSatang: Number(versionRel?.reward_satang_snapshot ?? 0),
      flags,
      appeals,
      answers,
    };
  });

  const withdrawals = (withdrawalsRes.data ?? []).map((w) => ({
    id: String(w.id),
    userId: String(w.user_id),
    displayName: userNameMap.get(String(w.user_id)) ?? "ผู้ใช้งาน",
    isOwnRequest: String(w.user_id) === user.id,
    amountSatang: Number(w.amount_satang ?? 0),
    feeSatang: Number(w.fee_satang ?? 0),
    status: String(w.status),
    failureReason: w.failure_reason ? String(w.failure_reason) : null,
    createdAt: String(w.created_at),
    updatedAt: String(w.updated_at),
  }));

  const erasureRequests = (erasureRes.data ?? []).map((e) => ({
    id: String(e.id),
    userId: String(e.user_id),
    displayName: userNameMap.get(String(e.user_id)) ?? "ผู้ใช้งาน",
    isOwnRequest: String(e.user_id) === user.id,
    status: String(e.status),
    blockingReasons: Array.isArray(e.blocking_reasons)
      ? e.blocking_reasons.map((item) => String(item))
      : [],
    notes: e.notes ? String(e.notes) : null,
    createdAt: String(e.created_at),
    updatedAt: String(e.updated_at),
  }));

  const refundRequests = (refundsRes.data ?? []).map((rf) => {
    const proj = Array.isArray(rf.research_projects)
      ? rf.research_projects[0]
      : rf.research_projects;
    const requesterUserId = String(rf.requester_user_id);
    return {
      id: String(rf.id),
      projectId: String(rf.project_id),
      projectTitle: String(proj?.title ?? "โครงการวิจัย"),
      projectStatus: String(proj?.status ?? ""),
      requesterUserId,
      requesterName: userNameMap.get(requesterUserId) ?? "ผู้ใช้งาน",
      isOwnRequest:
        requesterUserId === user.id || String(proj?.owner_id ?? "") === user.id,
      amountSatang: Number(rf.amount_satang ?? 0),
      status: String(rf.status),
      reason: String(rf.reason ?? ""),
      destinationNote: rf.destination_note ? String(rf.destination_note) : null,
      transferRef: rf.transfer_ref ? String(rf.transfer_ref) : null,
      rejectionReason: rf.rejection_reason ? String(rf.rejection_reason) : null,
      createdAt: String(rf.created_at),
      updatedAt: String(rf.updated_at),
    };
  });

  return apiSuccess({
    viewerRoles: roles,
    capabilities,
    counts: {
      projects: projects.length,
      ethicsDocs: ethicsDocs.length,
      responses: responses.length,
      withdrawals: withdrawals.length,
      refundRequests: refundRequests.length,
      erasureRequests: erasureRequests.length,
    },
    projects,
    ethicsDocs,
    responses,
    withdrawals,
    refundRequests,
    erasureRequests,
  });
}
