import { z } from 'zod';
import { apiError, apiSuccess } from '@/lib/api/response';
import { ERROR_CODES } from '@/lib/i18n/errors';
import { createSupabaseAdminClient, createSupabaseServerClient } from '@/lib/supabase/v1';
import { evaluateSurveyKycGate } from '@/modules/identity/gate';
import { evaluateAgeRecordStatus } from '@/modules/profiles/completion';
import { responseSandboxEnabled } from '@/modules/surveys/sandbox';

const uuid = z.string().uuid();
const revision = z.number().int().positive();
const command = z.discriminatedUnion('action', [
  z.object({ action: z.literal('read') }).strict(),
  z.object({ action: z.literal('start'), version: uuid, accepted: z.literal(true),
    consentVersion: z.string().trim().min(1).max(30) }).strict(),
  z.object({ action: z.literal('withdraw'), version: uuid, revision }).strict(),
  z.object({ action: z.enum(['save', 'submit']), version: uuid, revision,
    answers: z.record(uuid, z.union([z.string().max(5000), z.array(uuid).max(50)])) }).strict(),
]);

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!responseSandboxEnabled()) return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503);
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503);
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return apiError(ERROR_CODES.UNAUTHENTICATED, 401);
  const { id } = await context.params;
  const parsed = command.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !uuid.safeParse(id).success) return apiError(ERROR_CODES.VALIDATION_FAILED, 400);
  const op = parsed.data;

  // Enforce strict KYC gate before starting a survey when live KYC or REQUIRE_KYC_FOR_SURVEYS is enabled.
  if (op.action === 'start') {
    const kycGate = await evaluateSurveyKycGate({
      userId: user.id,
      supabase,
      adminClient: admin,
    });
    if (!kycGate.allowed) {
      const blocked = apiError(ERROR_CODES.FORBIDDEN, 403, {
        reason: 'kyc_verification_required',
        kycStatus: kycGate.kycStatus,
        redirectTo: kycGate.redirectTo,
      });
      blocked.headers.set('Cache-Control', 'private, no-store');
      return blocked;
    }
  }

  // Enforce minimum age 20 (Thai legal age of majority) in application code
  // in addition to the legacy >= 18 check inside the `sandbox_response` SQL RPC.
  let ageSatisfied: boolean | null = null;
  if ((op.action === 'start' || op.action === 'read') && typeof admin.from === 'function') {
    const appMeta =
      user.app_metadata && typeof user.app_metadata === 'object'
        ? (user.app_metadata as Record<string, unknown>)
        : {};
    const userMeta =
      user.user_metadata && typeof user.user_metadata === 'object'
        ? (user.user_metadata as Record<string, unknown>)
        : {};
    const rawBirthDate =
      typeof appMeta.birth_date === 'string'
        ? appMeta.birth_date
        : typeof userMeta.birth_date === 'string'
          ? userMeta.birth_date
          : null;
    const { data: prof } = await admin
      .from('respondent_profiles')
      .select('birth_year, age_confirmed_18_plus')
      .eq('user_id', user.id)
      .maybeSingle();
    ageSatisfied = evaluateAgeRecordStatus({
      birthDate: rawBirthDate,
      birthYear: prof?.birth_year,
      ageConfirmed18Plus: prof?.age_confirmed_18_plus,
    }).satisfied;

    if (op.action === 'start' && !ageSatisfied) {
      const blocked = apiSuccess({ state: 'age' }, 200, { isMock: true, mode: 'sandbox' });
      blocked.headers.set('Cache-Control', 'private, no-store');
      return blocked;
    }
  }

  const { data, error } = await admin.rpc('sandbox_response', {
    p_user: user.id, p_survey: id, p_action: op.action,
    p_version: 'version' in op ? op.version : null,
    p_consent: op.action === 'start' ? op.consentVersion : null,
    p_revision: 'revision' in op ? op.revision : null,
    p_answers: 'answers' in op ? op.answers : {},
  });
  if (error || !data) {
    if (error?.code === '23505') return apiError(ERROR_CODES.DUPLICATE_RESPONSE, 409);
    if (error?.message === 'invalid_answer') return apiError(ERROR_CODES.VALIDATION_FAILED, 422);
    return apiError(ERROR_CODES.INTERNAL_ERROR, 503);
  }
  const effectiveData =
    ageSatisfied === false &&
    typeof data === 'object' &&
    data !== null &&
    (data as { state?: unknown }).state === 'ready'
      ? { state: 'age' }
      : data;
  const response = apiSuccess(effectiveData, 200, { isMock: true, mode: 'sandbox' });
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}
