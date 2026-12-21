import { runtimePolicy } from '@/lib/env';
import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api/response";
import { ERROR_CODES } from "@/lib/i18n/errors";
import type { AppRole } from "@/lib/security/rbac";
import { BACK_OFFICE_ROLES } from "@/lib/routing";
import { getProviderModes } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/v1";

const patchMeSchema = z
  .object({
    hasSeenCreatorOnboarding: z.boolean().optional(),
    displayName: z.string().trim().min(2).max(100).optional(),
  })
  .strict();

export async function GET() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503);
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return apiError(ERROR_CODES.UNAUTHENTICATED, 401);
  }

  const [{ data: userRow }, { data: roleRows, error: roleError }, { data: identity }] =
    await Promise.all([
      supabase
        .from("users")
        .select("display_name, has_seen_creator_onboarding")
        .eq("id", user.id)
        .maybeSingle(),
      supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id),
      supabase
        .from("identity_verifications")
        .select("status")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

  if (roleError) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  const roles = (roleRows ?? []).map((row) => row.role as AppRole);
  const isBackOffice = roles.some((role) => BACK_OFFICE_ROLES.includes(role));
  const modes = getProviderModes();
  const identityStatus = identity?.status ?? "unverified";

  return apiSuccess(
    {
      user: {
        id: user.id,
        email: user.email ?? null,
        displayName: userRow?.display_name ?? null,
        emailConfirmed: Boolean(user.email_confirmed_at),
        hasSeenCreatorOnboarding: Boolean(userRow?.has_seen_creator_onboarding),
      },
      roles,
      isBackOffice,
      verification: {
        contactVerified: Boolean(user.email_confirmed_at || user.phone_confirmed_at),
        identityStatus,
        ageVerificationSource: identityStatus === "verified" ? "kyc" : "self_declared",
        isMock: modes.identity === "mock",
      },
    },
    200,
    { isMock: modes.identity === "mock" },
  );
}

export async function PATCH(request: Request) {
  if (!runtimePolicy().accountWrites) return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503);
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503);
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return apiError(ERROR_CODES.UNAUTHENTICATED, 401);
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = patchMeSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(ERROR_CODES.VALIDATION_FAILED, 400, {
      issues: parsed.error.flatten(),
    });
  }

  const updatePayload: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (parsed.data.hasSeenCreatorOnboarding !== undefined) {
    updatePayload.has_seen_creator_onboarding = parsed.data.hasSeenCreatorOnboarding;
  }
  if (parsed.data.displayName !== undefined) {
    updatePayload.display_name = parsed.data.displayName;
  }

  const { data: updated, error } = await supabase
    .from("users")
    .update(updatePayload)
    .eq("id", user.id)
    .select("id, display_name, has_seen_creator_onboarding")
    .maybeSingle();

  if (error) {
    return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  }

  if (parsed.data.displayName !== undefined) {
    // Keep respondent_profiles.display_alias and auth metadata in sync with the account display name.
    await Promise.all([
      supabase
        .from("respondent_profiles")
        .update({
          display_alias: parsed.data.displayName.slice(0, 60),
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", user.id),
      supabase.auth
        .updateUser({ data: { display_name: parsed.data.displayName } })
        .catch(() => null),
    ]);
  }

  return apiSuccess({
    user: {
      id: user.id,
      displayName: updated?.display_name ?? parsed.data.displayName ?? null,
      hasSeenCreatorOnboarding: Boolean(updated?.has_seen_creator_onboarding),
    },
  });
}
