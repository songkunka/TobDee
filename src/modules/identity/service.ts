import { sanitizeForAudit } from "@/lib/security/pii";
import * as supabaseV1 from "@/lib/supabase/v1";
import {
  minimizeVerifiedIdentityClaims,
  type RawVerifiedIdentityClaims,
} from "./data-minimization";
import {
  fetchDiditDecision,
  parseDiditDecision,
  readDiditConfig,
} from "./didit";
import { evaluateIdentityVerificationReadiness } from "./readiness";

type EnvSource = Readonly<Record<string, string | undefined>>;

export type NormalizedIdentityStatus =
  | "unverified"
  | "pending"
  | "manual_review"
  | "verified"
  | "rejected"
  | "expired";

export type LiveIdentityProvider = "didit" | "iapp" | "thaid_rp" | "ekyc_vendor";

export type KycRejectionReason =
  | "age_below_minimum"
  | "duplicate_identity_detected"
  | "liveness_failed"
  | "face_mismatch"
  | "document_unreadable"
  | "provider_declined"
  | "session_expired"
  | "verification_failed";

export interface UserIdentitySummary {
  status: NormalizedIdentityStatus;
  isVerifiedByLiveProvider: boolean;
  provider: string | null;
  verifiedAt: string | null;
  expiresAt: string | null;
  rejectionReason: KycRejectionReason | null;
  pendingSessionId: string | null;
}

export type SupabaseAdminLike = NonNullable<
  ReturnType<typeof supabaseV1.createSupabaseAdminClient>
>;
export type SupabaseServerLike = NonNullable<
  Awaited<ReturnType<typeof supabaseV1.createSupabaseServerClient>>
>;

export interface RecordPendingSessionInput {
  userId: string;
  provider: LiveIdentityProvider;
  sessionId: string;
  adminClient?: SupabaseAdminLike | null;
  now?: Date;
  env?: EnvSource;
}

export interface FinalizeIdentityVerificationInput {
  userId: string;
  provider: LiveIdentityProvider;
  sessionId?: string | null;
  outcome: "verified" | "pending" | "manual_review" | "rejected" | "expired";
  /** Transient raw claims held ONLY in memory for immediate PDPA minimization. Never persisted or logged. */
  claims?: RawVerifiedIdentityClaims | null;
  rejectionReason?: KycRejectionReason | null;
  pepper?: string;
  actorRole?: "user" | "system";
  adminClient?: SupabaseAdminLike | null;
  now?: Date;
  env?: EnvSource;
}

export interface FinalizeIdentityVerificationResult {
  status: NormalizedIdentityStatus;
  isVerifiedByLiveProvider: boolean;
  provider: LiveIdentityProvider;
  verifiedAt: string | null;
  expiresAt: string | null;
  rejectionReason: KycRejectionReason | null;
  alreadyVerified?: boolean;
}

const LIVE_IDENTITY_PROVIDERS = new Set<string>([
  "didit",
  "iapp",
  "thaid_rp",
  "ekyc_vendor",
]);

const VALID_REJECTION_REASONS = new Set<KycRejectionReason>([
  "age_below_minimum",
  "duplicate_identity_detected",
  "liveness_failed",
  "face_mismatch",
  "document_unreadable",
  "provider_declined",
  "session_expired",
  "verification_failed",
]);

const DEFAULT_VALIDITY_DAYS = 730;
const REASON_REF_PREFIX = "reason:";

function resolveAdminClient(
  override?: SupabaseAdminLike | null,
): SupabaseAdminLike | null {
  if (override) return override;
  if (typeof supabaseV1.createSupabaseAdminClient === "function") {
    return supabaseV1.createSupabaseAdminClient();
  }
  return null;
}

export function resolveDbEnvironment(
  source: EnvSource = process.env,
): "local" | "sandbox" | "production" {
  const appEnv = source.APP_ENV?.trim();
  if (appEnv === "production") return "production";
  if (appEnv === "staging" || appEnv === "sandbox") return "sandbox";
  return "local";
}

function resolveValidityDays(source: EnvSource = process.env): number {
  const raw = source.IDENTITY_VERIFICATION_VALIDITY_DAYS?.trim();
  if (!raw) return DEFAULT_VALIDITY_DAYS;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed >= 30 && parsed <= 3650
    ? parsed
    : DEFAULT_VALIDITY_DAYS;
}

function encodeFailedProviderRef(reason: KycRejectionReason): string {
  return `${REASON_REF_PREFIX}${reason}`;
}

export function decodeRejectionReason(
  providerRef: string | null | undefined,
): KycRejectionReason | null {
  if (!providerRef || !providerRef.startsWith(REASON_REF_PREFIX)) {
    return null;
  }
  const candidate = providerRef.slice(REASON_REF_PREFIX.length) as KycRejectionReason;
  return VALID_REJECTION_REASONS.has(candidate) ? candidate : null;
}

function normalizeDbStatus(raw: string | null | undefined): NormalizedIdentityStatus {
  switch (raw) {
    case "verified":
      return "verified";
    case "pending":
      return "pending";
    case "manual_review":
      return "manual_review";
    case "failed":
    case "rejected":
      return "rejected";
    case "expired":
      return "expired";
    default:
      return "unverified";
  }
}

async function writeIdentityAuditLog(
  admin: SupabaseAdminLike,
  input: {
    actorId: string | null;
    actorRole: "user" | "system";
    action: string;
    entityId: string;
    after: Record<string, unknown>;
  },
): Promise<void> {
  try {
    if (typeof admin.from !== "function") return;
    await admin.from("audit_logs").insert({
      actor_id: input.actorId,
      actor_role: input.actorRole,
      action: input.action,
      entity_type: "identity_verification",
      entity_id: input.entityId,
      before_json: null,
      after_json: sanitizeForAudit(input.after),
    });
  } catch {
    // Audit logging error must never leak PII or crash non-critical paths.
  }
}

async function readVaultRow(
  admin: SupabaseAdminLike,
  userId: string,
): Promise<{
  legal_verification_status?: string;
  provider?: string;
  is_mock?: boolean;
  updated_at?: string | null;
} | null> {
  try {
    if (typeof admin.schema !== "function") return null;
    const { data, error } = await admin
      .schema("identity_vault")
      .from("user_identities")
      .select("legal_verification_status, provider, is_mock, updated_at")
      .eq("user_id", userId)
      .maybeSingle();
    if (error || !data) return null;
    return data as {
      legal_verification_status?: string;
      provider?: string;
      is_mock?: boolean;
      updated_at?: string | null;
    };
  } catch {
    return null;
  }
}

async function upsertPublicVerificationRow(
  admin: SupabaseAdminLike,
  input: {
    userId: string;
    provider: LiveIdentityProvider;
    sessionId?: string | null;
    nextProviderRef: string | null;
    environment: "local" | "sandbox" | "production";
    dbStatus: "pending" | "manual_review" | "verified" | "failed" | "expired";
    verifiedAt: string | null;
    expiresAt: string | null;
  },
): Promise<void> {
  if (input.sessionId) {
    const { data: existing } = await admin
      .from("identity_verifications")
      .select("id")
      .eq("user_id", input.userId)
      .eq("provider", input.provider)
      .eq("provider_ref", input.sessionId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle()
      .then((res) => res, () => ({ data: null }));

    const existingId = (existing as { id?: string } | null)?.id;
    if (existingId) {
      const { error: updateErr } = await admin
        .from("identity_verifications")
        .update({
          status: input.dbStatus,
          provider_ref: input.nextProviderRef,
          verified_at: input.verifiedAt,
          expires_at: input.expiresAt,
        })
        .eq("id", existingId);
      if (updateErr) {
        throw new Error(`identity_verification_update_failed:${updateErr.message}`);
      }
      return;
    }
  }

  const { error: insertErr } = await admin
    .from("identity_verifications")
    .insert({
      user_id: input.userId,
      provider: input.provider,
      provider_ref: input.nextProviderRef,
      environment: input.environment,
      status: input.dbStatus,
      verified_at: input.verifiedAt,
      expires_at: input.expiresAt,
    });

  if (insertErr) {
    throw new Error(`identity_verification_insert_failed:${insertErr.message}`);
  }
}

/**
 * Records a newly started live KYC verification session (e.g. Didit hosted session)
 * as `pending` in both `public.identity_verifications` and `identity_vault.user_identities`.
 * Never downgrades an already live-verified identity.
 */
export async function recordPendingIdentitySession(
  input: RecordPendingSessionInput,
): Promise<{ alreadyVerified: boolean }> {
  const admin = resolveAdminClient(input.adminClient);
  if (!admin) {
    throw new Error("supabase_admin_not_configured");
  }

  const existingVault = await readVaultRow(admin, input.userId);
  if (
    existingVault?.legal_verification_status === "verified" &&
    existingVault.is_mock === false
  ) {
    return { alreadyVerified: true };
  }

  const nowIso = (input.now ?? new Date()).toISOString();
  const environment = resolveDbEnvironment(input.env);

  await upsertPublicVerificationRow(admin, {
    userId: input.userId,
    provider: input.provider,
    sessionId: null,
    nextProviderRef: input.sessionId,
    environment,
    dbStatus: "pending",
    verifiedAt: null,
    expiresAt: null,
  });

  if (typeof admin.schema === "function") {
    const { error: vaultError } = await admin
      .schema("identity_vault")
      .from("user_identities")
      .upsert(
        {
          user_id: input.userId,
          legal_verification_status: "pending",
          provider: input.provider,
          provider_reference_hash: null,
          is_mock: false,
          updated_at: nowIso,
        },
        { onConflict: "user_id" },
      );
    if (vaultError) {
      throw new Error(`identity_vault_upsert_failed:${vaultError.message}`);
    }
  }

  await writeIdentityAuditLog(admin, {
    actorId: input.userId,
    actorRole: "user",
    action: "identity.session_created",
    entityId: input.userId,
    after: {
      provider: input.provider,
      status: "pending",
    },
  });

  return { alreadyVerified: false };
}

/**
 * Authoritatively finalizes an identity verification attempt with PDPA data minimization:
 * - Evaluates minimum age 20 in memory via `minimizeVerifiedIdentityClaims()`
 * - Computes non-reversible salted HMAC hashes and discards raw national ID & full birthdate
 * - Enforces cross-account duplicate identity detection on `identity_vault.user_identities`
 * - Persists minimized outcomes to `identity_vault.user_identities`, `public.identity_verifications`,
 *   and append-only `public.audit_logs`
 */
export async function finalizeIdentityVerification(
  input: FinalizeIdentityVerificationInput,
): Promise<FinalizeIdentityVerificationResult> {
  const admin = resolveAdminClient(input.adminClient);
  if (!admin) {
    throw new Error("supabase_admin_not_configured");
  }

  const env = input.env ?? process.env;
  const now = input.now ?? new Date();
  const nowIso = now.toISOString();
  const environment = resolveDbEnvironment(env);
  const actorRole = input.actorRole ?? "system";

  // Idempotency guard: never downgrade or re-reject an already live-verified account.
  const existingVault = await readVaultRow(admin, input.userId);
  if (
    existingVault?.legal_verification_status === "verified" &&
    existingVault.is_mock === false
  ) {
    const provider = LIVE_IDENTITY_PROVIDERS.has(existingVault.provider ?? "")
      ? (existingVault.provider as LiveIdentityProvider)
      : input.provider;
    return {
      status: "verified",
      isVerifiedByLiveProvider: true,
      provider,
      verifiedAt: existingVault.updated_at ?? null,
      expiresAt: null,
      rejectionReason: null,
      alreadyVerified: true,
    };
  }

  if (input.outcome === "verified") {
    if (!input.claims) {
      throw new Error("verified_outcome_requires_claims");
    }
    const pepper = (input.pepper ?? env.IDENTITY_HASH_PEPPER ?? "").trim();
    const minimized = minimizeVerifiedIdentityClaims(
      {
        ...input.claims,
        provider: input.claims.provider ?? input.provider,
      },
      pepper,
      now,
    );

    // 1. Enforce minimum legal age 20 (Thai Civil and Commercial Code Section 19).
    if (!minimized.isAge20Plus) {
      const reason: KycRejectionReason = "age_below_minimum";

      if (typeof admin.schema === "function") {
        const { error: vaultErr } = await admin
          .schema("identity_vault")
          .from("user_identities")
          .upsert(
            {
              user_id: input.userId,
              legal_verification_status: "rejected",
              provider: input.provider,
              provider_reference_hash: minimized.providerReferenceHash,
              duplicate_signal_hash: null,
              is_mock: false,
              updated_at: nowIso,
            },
            { onConflict: "user_id" },
          );
        if (vaultErr) {
          throw new Error(`identity_vault_upsert_failed:${vaultErr.message}`);
        }
      }

      await upsertPublicVerificationRow(admin, {
        userId: input.userId,
        provider: input.provider,
        sessionId: input.sessionId,
        nextProviderRef: encodeFailedProviderRef(reason),
        environment,
        dbStatus: "failed",
        verifiedAt: null,
        expiresAt: null,
      });

      await writeIdentityAuditLog(admin, {
        actorId: input.userId,
        actorRole,
        action: "identity.verification_rejected",
        entityId: input.userId,
        after: {
          provider: input.provider,
          status: "rejected",
          reason,
        },
      });

      return {
        status: "rejected",
        isVerifiedByLiveProvider: false,
        provider: input.provider,
        verifiedAt: null,
        expiresAt: null,
        rejectionReason: reason,
      };
    }

    // 2. Cross-account duplicate identity prevention (fail-closed on query errors).
    if (typeof admin.schema !== "function") {
      throw new Error("identity_vault_client_required");
    }

    const { data: duplicateRow, error: duplicateError } = await admin
      .schema("identity_vault")
      .from("user_identities")
      .select("user_id")
      .eq("duplicate_signal_hash", minimized.duplicateSignalHash)
      .eq("legal_verification_status", "verified")
      .neq("user_id", input.userId)
      .limit(1)
      .maybeSingle();

    if (duplicateError) {
      throw new Error(`identity_duplicate_check_failed:${duplicateError.message}`);
    }

    const duplicateUserId = (duplicateRow as { user_id?: string } | null)?.user_id;
    if (duplicateUserId && duplicateUserId !== input.userId) {
      const reason: KycRejectionReason = "duplicate_identity_detected";

      const { error: vaultErr } = await admin
        .schema("identity_vault")
        .from("user_identities")
        .upsert(
          {
            user_id: input.userId,
            legal_verification_status: "rejected",
            provider: input.provider,
            provider_reference_hash: minimized.providerReferenceHash,
            duplicate_signal_hash: null,
            is_mock: false,
            updated_at: nowIso,
          },
          { onConflict: "user_id" },
        );
      if (vaultErr) {
        throw new Error(`identity_vault_upsert_failed:${vaultErr.message}`);
      }

      await upsertPublicVerificationRow(admin, {
        userId: input.userId,
        provider: input.provider,
        sessionId: input.sessionId,
        nextProviderRef: encodeFailedProviderRef(reason),
        environment,
        dbStatus: "failed",
        verifiedAt: null,
        expiresAt: null,
      });

      await writeIdentityAuditLog(admin, {
        actorId: input.userId,
        actorRole,
        action: "identity.duplicate_detected",
        entityId: input.userId,
        after: {
          provider: input.provider,
          status: "rejected",
          reason,
        },
      });

      return {
        status: "rejected",
        isVerifiedByLiveProvider: false,
        provider: input.provider,
        verifiedAt: null,
        expiresAt: null,
        rejectionReason: reason,
      };
    }

    // 3. Persist verified minimized outcome (hashes + age confirmation only, zero raw PII).
    const validityDays = resolveValidityDays(env);
    const expiresAt = new Date(
      now.getTime() + validityDays * 86_400_000,
    ).toISOString();

    const { error: vaultErr } = await admin
      .schema("identity_vault")
      .from("user_identities")
      .upsert(
        {
          user_id: input.userId,
          legal_verification_status: "verified",
          provider: input.provider,
          provider_reference_hash: minimized.providerReferenceHash,
          duplicate_signal_hash: minimized.duplicateSignalHash,
          is_mock: false,
          updated_at: nowIso,
        },
        { onConflict: "user_id" },
      );
    if (vaultErr) {
      throw new Error(`identity_vault_upsert_failed:${vaultErr.message}`);
    }

    await upsertPublicVerificationRow(admin, {
      userId: input.userId,
      provider: input.provider,
      sessionId: input.sessionId,
      nextProviderRef: minimized.providerReferenceHash,
      environment,
      dbStatus: "verified",
      verifiedAt: nowIso,
      expiresAt,
    });

    // Best-effort upgrade of respondent_profiles verification markers (only birth_year, never raw birthdate).
    const profilePatch: Record<string, unknown> = {
      age_verification_source: "provider_kyc",
      profile_source: "verified",
      age_confirmed_18_plus: true,
      updated_at: nowIso,
    };
    if (minimized.birthYear !== null) {
      profilePatch.birth_year = minimized.birthYear;
    }
    await admin
      .from("respondent_profiles")
      .update(profilePatch)
      .eq("user_id", input.userId)
      .then(() => null, () => null);

    await writeIdentityAuditLog(admin, {
      actorId: input.userId,
      actorRole,
      action: "identity.verification_verified",
      entityId: input.userId,
      after: {
        provider: input.provider,
        status: "verified",
        isAge20Plus: true,
      },
    });

    return {
      status: "verified",
      isVerifiedByLiveProvider: true,
      provider: input.provider,
      verifiedAt: nowIso,
      expiresAt,
      rejectionReason: null,
    };
  }

  if (input.outcome === "pending" || input.outcome === "manual_review") {
    if (typeof admin.schema === "function") {
      const { error: vaultErr } = await admin
        .schema("identity_vault")
        .from("user_identities")
        .upsert(
          {
            user_id: input.userId,
            legal_verification_status: "pending",
            provider: input.provider,
            is_mock: false,
            updated_at: nowIso,
          },
          { onConflict: "user_id" },
        );
      if (vaultErr) {
        throw new Error(`identity_vault_upsert_failed:${vaultErr.message}`);
      }
    }

    await upsertPublicVerificationRow(admin, {
      userId: input.userId,
      provider: input.provider,
      sessionId: input.sessionId,
      nextProviderRef: input.sessionId ?? null,
      environment,
      dbStatus: input.outcome,
      verifiedAt: null,
      expiresAt: null,
    });

    await writeIdentityAuditLog(admin, {
      actorId: input.userId,
      actorRole,
      action: "identity.verification_pending",
      entityId: input.userId,
      after: {
        provider: input.provider,
        status: input.outcome,
      },
    });

    return {
      status: input.outcome,
      isVerifiedByLiveProvider: false,
      provider: input.provider,
      verifiedAt: null,
      expiresAt: null,
      rejectionReason: null,
    };
  }

  // Rejected or expired outcome
  const reason: KycRejectionReason =
    input.rejectionReason ??
    (input.outcome === "expired" ? "session_expired" : "verification_failed");
  const dbStatus = input.outcome === "expired" ? "expired" : "failed";

  if (typeof admin.schema === "function") {
    const { error: vaultErr } = await admin
      .schema("identity_vault")
      .from("user_identities")
      .upsert(
        {
          user_id: input.userId,
          legal_verification_status: "rejected",
          provider: input.provider,
          is_mock: false,
          updated_at: nowIso,
        },
        { onConflict: "user_id" },
      );
    if (vaultErr) {
      throw new Error(`identity_vault_upsert_failed:${vaultErr.message}`);
    }
  }

  await upsertPublicVerificationRow(admin, {
    userId: input.userId,
    provider: input.provider,
    sessionId: input.sessionId,
    nextProviderRef: encodeFailedProviderRef(reason),
    environment,
    dbStatus,
    verifiedAt: null,
    expiresAt: null,
  });

  await writeIdentityAuditLog(admin, {
    actorId: input.userId,
    actorRole,
    action: "identity.verification_rejected",
    entityId: input.userId,
    after: {
      provider: input.provider,
      status: input.outcome,
      reason,
    },
  });

  return {
    status: input.outcome,
    isVerifiedByLiveProvider: false,
    provider: input.provider,
    verifiedAt: null,
    expiresAt: null,
    rejectionReason: reason,
  };
}

/**
 * Returns the authoritative live identity verification summary for a user.
 * Cross-checks `public.identity_verifications` and (when available) `identity_vault.user_identities`
 * so legacy mock rows never pass as live verification.
 */
export async function getUserIdentitySummary(
  userId: string,
  options?: {
    supabase?: SupabaseServerLike | null;
    adminClient?: SupabaseAdminLike | null;
    now?: Date;
  },
): Promise<UserIdentitySummary> {
  const admin = resolveAdminClient(options?.adminClient);
  const reader = admin ?? options?.supabase ?? null;
  const nowMs = (options?.now ?? new Date()).getTime();

  if (!reader) {
    return {
      status: "unverified",
      isVerifiedByLiveProvider: false,
      provider: null,
      verifiedAt: null,
      expiresAt: null,
      rejectionReason: null,
      pendingSessionId: null,
    };
  }

  const [{ data: record }, vaultRow] = await Promise.all([
    reader
      .from("identity_verifications")
      .select("status, provider, provider_ref, verified_at, expires_at, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle()
      .then((res) => res, () => ({ data: null })),
    admin ? readVaultRow(admin, userId) : Promise.resolve(null),
  ]);

  const row = record as {
    status?: string | null;
    provider?: string | null;
    provider_ref?: string | null;
    verified_at?: string | null;
    expires_at?: string | null;
  } | null;

  const expiresAt = row?.expires_at ? String(row.expires_at) : null;
  const expired = Boolean(expiresAt && Date.parse(expiresAt) <= nowMs);
  let status: NormalizedIdentityStatus = expired
    ? "expired"
    : normalizeDbStatus(row?.status);
  let provider = row?.provider ? String(row.provider) : null;
  let verifiedAt = row?.verified_at ? String(row.verified_at) : null;

  // If public record is absent but identity_vault holds a live verified entry, honor it.
  if (
    status === "unverified" &&
    vaultRow?.legal_verification_status === "verified" &&
    vaultRow.is_mock === false
  ) {
    status = "verified";
    provider = vaultRow.provider ?? provider;
    verifiedAt = vaultRow.updated_at ?? verifiedAt;
  }

  const isLiveProvider = Boolean(provider && LIVE_IDENTITY_PROVIDERS.has(provider));
  const vaultAgrees =
    vaultRow === null
      ? true
      : vaultRow.legal_verification_status === "verified" &&
        vaultRow.is_mock === false;

  const isVerifiedByLiveProvider =
    status === "verified" && !expired && isLiveProvider && vaultAgrees;

  const rejectionReason: KycRejectionReason | null =
    status === "rejected"
      ? decodeRejectionReason(row?.provider_ref) ?? "verification_failed"
      : status === "expired"
        ? "session_expired"
        : null;

  const rawRef = row?.provider_ref ? String(row.provider_ref) : null;
  const pendingSessionId =
    (status === "pending" || status === "manual_review") &&
    provider === "didit" &&
    rawRef &&
    !rawRef.startsWith(REASON_REF_PREFIX)
      ? rawRef
      : null;

  return {
    status,
    isVerifiedByLiveProvider,
    provider,
    verifiedAt,
    expiresAt,
    rejectionReason,
    pendingSessionId,
  };
}

/**
 * Authoritative server-to-server poll of a pending Didit v3 verification session.
 * Enables seamless verification on return to `/kyc?kyc_return=1` even on localhost
 * without a public webhook tunnel, while enforcing strict session ownership checks.
 */
export async function syncDiditVerificationSession(
  userId: string,
  options?: {
    sessionId?: string | null;
    supabase?: SupabaseServerLike | null;
    adminClient?: SupabaseAdminLike | null;
    env?: EnvSource;
    fetchImpl?: typeof fetch;
    now?: Date;
  },
): Promise<UserIdentitySummary> {
  const env = options?.env ?? process.env;
  const admin = resolveAdminClient(options?.adminClient);
  const summary = await getUserIdentitySummary(userId, {
    supabase: options?.supabase,
    adminClient: admin,
    now: options?.now,
  });

  if (summary.isVerifiedByLiveProvider) {
    return summary;
  }

  const readiness = evaluateIdentityVerificationReadiness(env);
  const diditConfig = readDiditConfig(env);
  if (!readiness.enabled || readiness.mode !== "didit" || !diditConfig || !admin) {
    return summary;
  }

  // Strictly resolve a Didit session owned by this authenticated user.
  let targetSessionId: string | null = summary.pendingSessionId;
  const requestedSessionId = options?.sessionId?.trim();
  if (requestedSessionId && requestedSessionId !== targetSessionId) {
    const { data: ownedRow } = await admin
      .from("identity_verifications")
      .select("provider_ref")
      .eq("user_id", userId)
      .eq("provider", "didit")
      .eq("provider_ref", requestedSessionId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle()
      .then((res) => res, () => ({ data: null }));

    if ((ownedRow as { provider_ref?: string } | null)?.provider_ref) {
      targetSessionId = requestedSessionId;
    }
  }

  if (!targetSessionId) {
    return summary;
  }

  const decisionJson = await fetchDiditDecision(
    diditConfig,
    targetSessionId,
    options?.fetchImpl,
  );
  const parsed = parseDiditDecision(decisionJson);

  // Defense-in-depth: never apply a decision belonging to a different vendor_data user.
  if (parsed.vendorData && parsed.vendorData !== userId) {
    return summary;
  }

  if (parsed.outcome === "pending") {
    return summary;
  }

  const finalized = await finalizeIdentityVerification({
    userId,
    provider: "didit",
    sessionId: targetSessionId,
    outcome: parsed.outcome,
    claims: parsed.claims,
    rejectionReason: parsed.rejectionReason,
    actorRole: "user",
    adminClient: admin,
    now: options?.now,
    env,
  });

  return {
    status: finalized.status,
    isVerifiedByLiveProvider: finalized.isVerifiedByLiveProvider,
    provider: finalized.provider,
    verifiedAt: finalized.verifiedAt,
    expiresAt: finalized.expiresAt,
    rejectionReason: finalized.rejectionReason,
    pendingSessionId:
      finalized.status === "pending" || finalized.status === "manual_review"
        ? targetSessionId
        : null,
  };
}
