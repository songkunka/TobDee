import { afterEach, expect, it, vi } from 'vitest';
import { runtimePolicy, isSupabaseConfigured } from '@/lib/env';
import { createProviders } from '@/providers';
import { GET as health } from '@/app/api/health/route';
import { GET as v1 } from '@/app/api/v1/health/route';
import { POST as withdraw } from '@/app/api/v1/withdrawals/route';
import { POST as identity } from '@/app/api/v1/identity/sessions/route';
import { POST as review } from '@/app/api/v1/admin/responses/[id]/decision/route';
import { POST as create } from '@/app/api/v1/my-surveys/route';
import { PUT as save } from '@/app/api/v1/my-surveys/[id]/survey/route';
import { PATCH as profile } from '@/app/api/v1/profile/route';
import { trialEnv, useTrialEnv } from './trial-env';

const stagingRef = 's'.repeat(20);
const productionRef = 'p'.repeat(20);
const target = (ref: string) => 'https://' + ref + '.supabase.co';
const staging = {
  ...trialEnv, APP_ENV:'staging', NEXT_PUBLIC_APP_ENV:'staging',
  NEXT_PUBLIC_SUPABASE_URL: target(stagingRef),
  PRODUCTION_SUPABASE_PROJECT_REF:productionRef, STAGING_SUPABASE_PROJECT_REF:stagingRef,
  CONTEXT:'branch-deploy', BRANCH:'develop',
};
afterEach(()=>vi.unstubAllEnvs());

it('requires distinct pinned staging and production targets plus explicit opt-in', () => {
  expect(runtimePolicy(staging).sandboxWrites).toBe(true);
  expect(runtimePolicy(trialEnv).sandboxWrites).toBe(true);
  for (const change of [
    {NEXT_PUBLIC_SUPABASE_URL:target(productionRef)}, {NEXT_PUBLIC_SUPABASE_URL:target(stagingRef)+'.invalid'},
    {NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:54321'}, {STAGING_SUPABASE_PROJECT_REF:''},
    {PRODUCTION_SUPABASE_PROJECT_REF:stagingRef}, {PRODUCTION_SUPABASE_PROJECT_REF:''},
    {APP_ENV:'production'}, {NEXT_PUBLIC_APP_ENV:'production'}, {APP_ENV:'typo'},
    {CONTEXT:'production'}, {CONTEXT:'deploy-preview'}, {BRANCH:'main'},
    {ALLOW_SANDBOX_WRITES:'false'}, {ALLOW_SANDBOX_WRITES:undefined},
    {SUPABASE_SERVICE_ROLE_KEY:''}, {SUPABASE_SERVICE_ROLE_KEY:trialEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY}, {AI_PROVIDER_MODE:'live'}, {IDENTITY_PROVIDER_MODE:'thaid'},
    {NOTIFICATION_PROVIDER_MODE:'live'}, {PAYMENT_PROVIDER_MODE:'live'},
  ]) {
    expect(runtimePolicy({...staging,...change})).toMatchObject({
      sandboxWrites:false,accountWrites:false,liveServices:false,providers:{payment:'not_configured'},
    });
  }
});

it('keeps legitimate account changes separate from sandbox providers in production', () => {
  const prod = {
    APP_ENV:'production',NEXT_PUBLIC_APP_ENV:'production',NEXT_PUBLIC_SUPABASE_URL:target(productionRef),
    NEXT_PUBLIC_SUPABASE_ANON_KEY:'test',PRODUCTION_SUPABASE_PROJECT_REF:productionRef,
    CONTEXT:'production',BRANCH:'main',
  };
  expect(runtimePolicy(prod)).toMatchObject({issues:[],accountWrites:true,sandboxWrites:false,liveServices:false});
  expect(runtimePolicy({...trialEnv,...prod}).sandboxWrites).toBe(false);
  expect(runtimePolicy({...prod,BRANCH:'develop'}).accountWrites).toBe(false);
});

it('allows production registration on Netlify main deploy without optional pin refs or duplicate APP_ENV', () => {
  const netlifyProd = {
    NEXT_PUBLIC_SUPABASE_URL: target(productionRef),
    NEXT_PUBLIC_SUPABASE_ANON_KEY: 'test',
    CONTEXT: 'production',
    BRANCH: 'main',
    ALLOW_SANDBOX_WRITES: '',
    IDENTITY_PROVIDER_MODE: '',
  };
  expect(runtimePolicy(netlifyProd)).toMatchObject({
    appEnv: 'production',
    issues: [],
    accountWrites: true,
    sandboxWrites: false,
    liveServices: false,
  });
  // Still blocks mismatched explicit production ref or pointing production at staging ref
  expect(runtimePolicy({
    ...netlifyProd,
    PRODUCTION_SUPABASE_PROJECT_REF: stagingRef,
  }).accountWrites).toBe(false);
  expect(runtimePolicy({
    ...netlifyProd,
    NEXT_PUBLIC_SUPABASE_URL: target(stagingRef),
    STAGING_SUPABASE_PROJECT_REF: stagingRef,
  }).accountWrites).toBe(false);
});

it('supports explicit Closed Beta full workflows on pinned Netlify production only', () => {
  const closedBeta = {
    NEXT_PUBLIC_SUPABASE_URL: target(productionRef),
    NEXT_PUBLIC_SUPABASE_ANON_KEY: 'public-key',
    SUPABASE_SERVICE_ROLE_KEY: 'service-role-key',
    PRODUCTION_SUPABASE_PROJECT_REF: productionRef,
    ALLOW_CLOSED_BETA_WORKFLOWS: 'true',
    CONTEXT: 'production',
    BRANCH: 'main',
  };
  expect(runtimePolicy(closedBeta)).toMatchObject({
    appEnv: 'production',
    issues: [],
    accountWrites: true,
    sandboxWrites: true,
    liveServices: false,
    providers: { identity: 'mock', payment: 'sandbox', ai: 'mock', notification: 'mock' },
  });
  // Requires pinned production ref, valid service key, and main production context
  expect(runtimePolicy({ ...closedBeta, PRODUCTION_SUPABASE_PROJECT_REF: '' }).sandboxWrites).toBe(false);
  expect(runtimePolicy({ ...closedBeta, SUPABASE_SERVICE_ROLE_KEY: '' }).sandboxWrites).toBe(false);
  expect(runtimePolicy({ ...closedBeta, BRANCH: 'develop' }).sandboxWrites).toBe(false);
  expect(runtimePolicy({ ...closedBeta, CONTEXT: 'deploy-preview' }).sandboxWrites).toBe(false);
});

it('never constructs providers or contacts Supabase on a disallowed write',async()=>{
  useTrialEnv();
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL',target(productionRef));
  expect(isSupabaseConfigured()).toBe(true);
  expect(()=>createProviders()).toThrow(/disabled/);
  const request = new Request('http://localhost/',{method:'POST'});
  const context = {params:Promise.resolve({id:'test'})};
  for (const response of await Promise.all([withdraw(request),identity(request),review(request,context),
    create(request),save(request,context),profile(request)])) expect(response.status).toBe(503);
});

it('returns minimal public liveness without leaking internal policy diagnostics on health endpoints', async () => {
  useTrialEnv();
  for (const mode of ['mock', 'live']) {
    vi.stubEnv('AI_PROVIDER_MODE', mode);
    const one = await health().json();
    const two = await v1().json();
    expect(one).toEqual({ ok: true, status: 'ok', service: 'tobdee' });
    expect(two.data).toEqual({ status: 'ok', service: 'tobdee' });
    const serialized = JSON.stringify([one, two]);
    expect(serialized).not.toMatch(/sandboxWrites|accountWrites|providers|issues|appEnv|isMock|test-only|127[.]0[.]0[.]1/);
  }
});
