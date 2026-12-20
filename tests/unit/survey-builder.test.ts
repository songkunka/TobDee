import { useTrialEnv } from './trial-env';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET, PUT } from '@/app/api/v1/my-surveys/[id]/survey/route';
import { editorData, move, newQuestion, normalize, problem, type StoredVersion } from '@/modules/surveys/builder';
import { areaOf, sharedPath } from '@/lib/workspace';
import { sanitizeNextPath } from '@/lib/routing';

const { rpc, getUser, from } = vi.hoisted(() => ({ rpc: vi.fn(), getUser: vi.fn(), from: vi.fn() }));
vi.mock('@/lib/supabase/v1', () => ({
  createSupabaseServerClient: () => ({ auth: { getUser }, from }),
  createSupabaseAdminClient: () => ({ rpc }),
}));

const id = '91d0a9c8-ca26-4a40-a9d5-ff909e11900f';
const project = { id, owner_id: 'owner', title: 'Project' };
const context = { params: Promise.resolve({ id }) };
const url = 'http://localhost/api/v1/my-surveys/' + id + '/survey';
const optionA = { label: 'A', value: 'a', sort_order: 0 };
const optionB = { label: 'B', value: 'b', sort_order: 1 };
const question = { ...newQuestion(), text: 'Pick one', question_type: 'single_choice' as const,
  is_required: true, options: [optionA, optionB] };
const draft = { consent_version: '1', consent_content_snapshot: 'test', estimated_minutes: 8,
  sections: [{ title: 'One', description: '', sort_order: 0, questions: [question] }] };
const base = { id, updated_at: '2026-12-20T12:00:00+00:00' };
const put = (data: object = { ...draft, base }) =>
  PUT(new Request(url, { method: 'PUT', body: JSON.stringify(data) }), context);
function result(data: unknown) {
  const chain = {
    select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), limit: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(), maybeSingle: vi.fn().mockResolvedValue({ data }),
  };
  return chain;
}

describe('owner survey editor', () => {
  afterEach(() => vi.unstubAllEnvs());
  beforeEach(() => {
    useTrialEnv();
    vi.resetAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: 'owner' } } });
    from.mockImplementation((table: string) => result(table === 'research_projects' ? project :
      table === 'surveys' ? { id: 'survey' } : null));
  });
  it('retains the creator area and safe deep link across sign-in', () => {
    const edit = '/my-surveys/' + id + '/edit';
    expect(areaOf(edit)).toBe('collect');
    expect(sanitizeNextPath(edit)).toBe(edit);
    const profile = sharedPath('/profile', edit);
    expect(sanitizeNextPath(profile)).toBe(profile);
    expect(sanitizeNextPath(edit + '/../../admin')).toBe('/dashboard');
  });
  it('rejects unauthenticated reads and writes', async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    expect((await GET(new Request(url), context)).status).toBe(401);
    expect((await put()).status).toBe(401);
    expect(from).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });
  it('denies a non-owner even if the table returns a row', async () => {
    getUser.mockResolvedValue({ data: { user: { id: 'someone-else' } } });
    expect((await GET(new Request(url), context)).status).toBe(404);
    expect((await put()).status).toBe(404);
    expect(rpc).not.toHaveBeenCalled();
  });
  it('returns an empty editor for a new owned survey', async () => {
    const response = await GET(new Request(url), context);
    expect(response.headers.get('cache-control')).toContain('no-store');
    expect((await response.json()).data).toEqual(editorData(project.title, null));
  });
  it('orders persisted sections, questions and options without mutating the source', () => {
    const { options, ...fields } = question;
    const stored = { ...fields, question_options: [...options].reverse() };
    const section = { ...draft.sections[0], questions: [{ ...stored, text: 'later', sort_order: 3 }, stored] };
    const row: StoredVersion = { ...base, ...draft, version_number: 4, is_locked: true, status: 'PUBLISHED',
      survey_sections: [{ ...section, sort_order: 2, title: 'later' }, section] };
    const data = editorData('Test', row);
    expect(data.draft.sections[0].title).toBe('One');
    expect(data.draft.sections[0].questions[0]).toEqual(question);
    expect(row.survey_sections[0].questions[0].question_options[0].label).toBe('B');
  });
  it('renumbers moved questions and options while retaining values', () => {
    const next = normalize({ ...draft, sections: [{ ...draft.sections[0],
      questions: move([{ ...question, options: move(question.options, 1, -1) }, newQuestion()], 0, 1) }] });
    const q = next.sections[0].questions[1];
    expect(q.sort_order).toBe(1);
    expect(q.options[0]).toEqual({ ...optionB, sort_order: 0 });
    expect(q.options[1]).toEqual({ ...optionA, sort_order: 1 });
    expect(q.is_required).toBe(true);
  });
  it('rejects invalid options and actor overrides before writes', async () => {
    const invalid = { ...draft, sections: [{ ...draft.sections[0], questions: [{ ...question, options: [optionA] }] }] };
    expect(problem(invalid)).toContain('2 ตัวเลือก');
    expect((await put({ ...invalid, base })).status).toBe(400);
    expect((await put({ ...draft, base, owner_id: 'other' })).status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });
  it('sends only an owner-scoped transaction with a version precondition', async () => {
    rpc.mockResolvedValue({ data: { versionNumber: 2, createdNewVersion: true } });
    expect((await put()).status).toBe(200);
    expect(rpc).toHaveBeenCalledWith('save_survey_draft', {
      p_owner: 'owner', p_project: id, p_base: id, p_updated: base.updated_at, p_draft: draft,
    });
    expect(rpc).toHaveBeenCalledTimes(1);
  });
  it.each([['draft_conflict',409],['project_not_found',404],['write_failure',500]])(
    'surfaces %s without attempting a destructive fallback', async (message, status) => {
      rpc.mockResolvedValue({ error: { message } });
      const res = await put();
      expect(res.status).toBe(status);
      expect(rpc).toHaveBeenCalledTimes(1);
    },
  );
});
