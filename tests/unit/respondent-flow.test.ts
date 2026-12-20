import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SurveyList } from '@/app/(app)/surveys/SurveyList';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { POST } from '@/app/api/v1/surveys/[id]/start/route';
import { evaluateLogicalSurveyDedup } from '@/modules/surveys/dedup';
import { evaluateSelfDeclaredAgeEligibility } from '@/modules/profiles/completion';
import { invalidAnswer, type Question } from '@/modules/surveys/response-flow';

const { rpc, getUser } = vi.hoisted(() => ({ rpc: vi.fn(), getUser: vi.fn() }));
vi.mock('@/lib/supabase/v1', () => ({
  createSupabaseServerClient: () => ({ auth: { getUser } }),
  createSupabaseAdminClient: () => ({ rpc }),
}));
const id = 'ec93fcaf-8fc1-427c-b237-b6c02db1a08a';
const version = 'c5560403-a9a7-4409-b6c2-f59cb0933ac4';
const start = { action: 'start', version, accepted: true, consentVersion: 'v1' };
const call = (body: object) => POST(new Request('http://localhost/test',
  { method: 'POST', body: JSON.stringify(body) }), { params: Promise.resolve({ id }) });

describe('respondent sandbox', () => {
  beforeEach(() => {
    vi.stubEnv('APP_ENV', 'sandbox');
    vi.stubEnv('NEXT_PUBLIC_APP_ENV', 'sandbox');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://localhost:54321');
    vi.stubEnv('IDENTITY_PROVIDER_MODE', 'mock');
    getUser.mockResolvedValue({ data: { user: { id: 'actor' } } });
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.clearAllMocks(); });
  it('keeps owner and preview cards read-only even when trial metadata exists', () => {
    vi.stubGlobal('React', React);
    const item = { id, own: true, title: 'test', category: 'test', description: null,
      consent: 'test', consentVersion: '1', starts: null, ends: null,
      minutes: null, reward: null, trial: { id, version } };
    for (const card of [item, { ...item, own: false, trial: null }]) {
      const html = renderToStaticMarkup(createElement(SurveyList, { items: [card] }));
      expect(html).not.toContain('ตรวจสิทธิ์ทดลอง');
      if (card.own) expect(html).toContain('ตอบเองไม่ได้');
    }
  });
  it('disables writes for hosted databases', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.org');
    expect((await call(start)).status).toBe(503);
    expect(rpc).not.toHaveBeenCalled();
  });
  it('requires explicit consent and rejects actor and quota overrides', async () => {
    for (const body of [{ ...start, accepted: false }, { ...start, userId: id }, { ...start, quota_id: id }]) {
      expect((await call(body)).status).toBe(400);
    }
    expect(rpc).not.toHaveBeenCalled();
  });
  it('routes concurrent retries through the same scoped RPC, without trusting client identity', async () => {
    rpc.mockResolvedValue({ data: { state: 'submitted' } });
    const response = await Promise.all(Array.from({ length: 8 }, () => call(start)));
    for (const r of response) {
      expect((await r.json()).data.state).toBe('submitted');
      expect(r.headers.get('cache-control')).toContain('no-store');
    }
    expect(rpc).toHaveBeenCalledTimes(8);
    for (const [fn, args] of rpc.mock.calls) {
      expect(fn).toBe('sandbox_response');
      expect(args).toMatchObject({ p_user: 'actor', p_survey: id, p_version: version, p_consent: 'v1' });
    }
  });
  it.each(['EXPIRED', 'WITHDRAWN', 'STARTED', 'SUBMITTED'])('never issues another attempt after %s', status => {
    expect(evaluateLogicalSurveyDedup({ allowMultipleResponses: true, maxResponsesPerRespondent: 5,
      responseCooldownHours: null }, [{ surveyId: id, surveyVersionId: 'older',
      attemptNumber: 1, submittedAt: null, status }]).allowed).toBe(false);
  });
  it('preserves the declared age threshold including older adults', () => {
    for (const age of [17, 18, 35, 75]) {
      const check = evaluateSelfDeclaredAgeEligibility(2026-age, true, 18, 2026);
      expect(check.eligible).toBe(age >= 18);
      expect(check.isAgeVerifiedByKyc).toBe(false);
    }
  });
  it('checks required and optional questions and rejects foreign choices', () => {
    const q: Question = { id, question_type: 'multiple_choice', text: 'test', description: '',
      is_required: true, question_options: [{ id: version, label: 'test' }] };
    expect(invalidAnswer(q, [])).toBe(true);
    expect(invalidAnswer({ ...q, is_required: false }, [])).toBe(false);
    expect(invalidAnswer(q, [version])).toBe(false);
    expect(invalidAnswer(q, [id])).toBe(true);
  });
});
