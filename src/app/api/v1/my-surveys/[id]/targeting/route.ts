import { apiError, apiSuccess } from '@/lib/api/response';
import { ERROR_CODES } from '@/lib/i18n/errors';
import { createSupabaseAdminClient, createSupabaseServerClient } from '@/lib/supabase/v1';
import { settingsSchema } from '@/modules/surveys/publication';
import { publicationSandbox } from '@/modules/surveys/sandbox';
import { normalizeTargetCriteria } from '@/modules/surveys/targeting';

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!publicationSandbox()) return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503);
  const { id } = await context.params;
  const client = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!client || !admin) return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503);
  const { data: { user }, error } = await client.auth.getUser();
  if (!user || error) return apiError(ERROR_CODES.UNAUTHENTICATED, 401);
  const { data: project } = await client.from('research_projects').select('owner_id')
    .eq('id', id).eq('owner_id', user.id).maybeSingle();
  if (project?.owner_id !== user.id) return apiError(ERROR_CODES.NOT_FOUND, 404);
  const parsed = settingsSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError(ERROR_CODES.VALIDATION_FAILED, 400);
  const input = parsed.data;
  const normalizedCriteria = normalizeTargetCriteria(input.criteria_json);
  const { data, error: failed } = await admin.rpc('configure_sandbox_survey', {
    p_project: id, p_actor: user.id, p_version: input.versionId, p_updated: input.updatedAt,
    p_reward: input.rewardSatang, p_criteria: normalizedCriteria,
    p_target: input.quotas[0].target_count, p_label: input.quotas[0].label,
  });
  if (failed || !data) return apiError(ERROR_CODES.VALIDATION_FAILED, 409);
  return apiSuccess(data, 200, { mode: 'sandbox', isMock: true });
}
