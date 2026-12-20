import { z } from 'zod';
import { apiError, apiSuccess } from '@/lib/api/response';
import { ERROR_CODES } from '@/lib/i18n/errors';
import { createSupabaseAdminClient, createSupabaseServerClient } from '@/lib/supabase/v1';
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
  const response = apiSuccess(data, 200, { isMock: true, mode: 'sandbox' });
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}
