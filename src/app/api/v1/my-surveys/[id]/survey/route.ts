import { runtimePolicy } from '@/lib/env';
import { apiError, apiSuccess } from '@/lib/api/response';
import { ERROR_CODES } from '@/lib/i18n/errors';
import { createSupabaseAdminClient, createSupabaseServerClient } from '@/lib/supabase/v1';
import { editorData, normalize, problem, saveSchema, type StoredVersion } from '@/modules/surveys/builder';

type Context = { params: Promise<{ id: string }> };

async function ownedSurvey(context: Context) {
  const { id } = await context.params;
  const client = await createSupabaseServerClient();
  if (!client) return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503);
  const { data: { user }, error } = await client.auth.getUser();
  if (error || !user) return apiError(ERROR_CODES.UNAUTHENTICATED, 401);

  const project = await client.from('research_projects').select('id,title,owner_id')
    .eq('id', id).eq('owner_id', user.id).maybeSingle();
  if (project.error) return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  if (!project.data || project.data.owner_id !== user.id) return apiError(ERROR_CODES.NOT_FOUND, 404);
  const survey = await client.from('surveys').select('id').eq('project_id', id).maybeSingle();
  if (survey.error) return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  if (!survey.data) return apiError(ERROR_CODES.NOT_FOUND, 404);
  return { client, owner: user.id, id, title: project.data.title, surveyId: survey.data.id };
}

export async function GET(_request: Request, context: Context) {
  const access = await ownedSurvey(context);
  if (access instanceof Response) return access;
  const { data, error } = await access.client.from('survey_versions')
    .select(`id,version_number,status,is_locked,updated_at,consent_version,consent_content_snapshot,
      estimated_minutes,survey_sections(title,description,sort_order,
        questions(text,description,question_type,is_required,is_screening,randomize_options,config_json,
          sort_order,question_options(label,value,sort_order)))`)
    .eq('survey_id', access.surveyId).order('version_number', { ascending: false }).limit(1).maybeSingle();
  if (error) return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  const response = apiSuccess(editorData(access.title, data as unknown as StoredVersion | null));
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}

export async function PUT(request: Request, context: Context) {
  if (!runtimePolicy().sandboxWrites) return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503);
  const access = await ownedSurvey(context);
  if (access instanceof Response) return access;
  const parsed = saveSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError(ERROR_CODES.VALIDATION_FAILED, 400);
  const { base, ...draft } = parsed.data;
  if (problem(draft)) return apiError(ERROR_CODES.VALIDATION_FAILED, 400);

  const admin = createSupabaseAdminClient();
  if (!admin) return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503);
  const { data, error } = await admin.rpc('save_survey_draft', {
    p_owner: access.owner, p_project: access.id, p_base: base?.id ?? null,
    p_updated: base?.updated_at ?? null, p_draft: normalize(draft),
  });
  if (error?.message === 'project_not_found') return apiError(ERROR_CODES.NOT_FOUND, 404);
  if (error?.message === 'draft_conflict' || error?.code === '23505')
    return apiError(ERROR_CODES.VALIDATION_FAILED, 409, { reason: 'draft_conflict' });
  if (error?.code === 'PGRST202') return apiError(ERROR_CODES.CONFIG_NOT_CONFIGURED, 503);
  if (error || !data) return apiError(ERROR_CODES.INTERNAL_ERROR, 500);
  return apiSuccess(data);
}
