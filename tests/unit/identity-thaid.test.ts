import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

(globalThis as { React?: typeof React }).React = React;

const userMock = vi.hoisted(() => vi.fn());
vi.mock('@/lib/supabase/v1', () => ({
  createSupabaseServerClient: async () => ({ auth: { getUser: userMock } }),
}));

import { POST as createIdentitySession } from '@/app/api/v1/identity/sessions/route';
import { GET as identityCallback } from '@/app/api/v1/identity/callback/route';
import { IdentityVerificationCard } from '@/app/(app)/kyc/IdentityVerificationCard';
import {
  createPkceChallenge,
  minimizeVerifiedIdentityClaims,
} from '@/modules/identity/data-minimization';
import { evaluateIdentityVerificationReadiness } from '@/modules/identity/readiness';

const FULL_THAID_ENV = {
  IDENTITY_VERIFICATION_MODE: 'thaid_rp',
  THAID_RP_APPROVED: 'true',
  THAID_CLIENT_ID: 'client-123',
  THAID_CLIENT_SECRET: 'secret-456',
  THAID_ISSUER_URL: 'https://imauth.bora.dopa.go.th',
  THAID_REDIRECT_URI: 'https://tobdee.netlify.app/api/v1/identity/callback',
  THAID_SCOPES: 'openid pid birthdate',
  IDENTITY_HASH_PEPPER: 'super-secret-pepper-for-tests-1234',
} as const;

describe('Identity Verification & ThaID (RP) — Readiness, Data Minimization, PKCE, and Honest UI', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    userMock.mockResolvedValue({ data: { user: { id: '11111111-1111-4111-8111-111111111111' } } });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('defaults to disabled and blocks ThaID RP without explicit approval or credentials', () => {
    const def = evaluateIdentityVerificationReadiness({});
    expect(def.enabled).toBe(false);
    expect(def.mode).toBe('disabled');
    expect(def.isThaiDConnected).toBe(false);
    expect(def.missingRequirements.length).toBeGreaterThan(0);

    const unapproved = evaluateIdentityVerificationReadiness({
      ...FULL_THAID_ENV,
      THAID_RP_APPROVED: 'false',
    });
    expect(unapproved.enabled).toBe(false);
    expect(unapproved.isThaiDConnected).toBe(false);
    expect(unapproved.reasonCode).toBe('thaid_rp_not_authorized');
    expect(unapproved.missingRequirements).toContain('dopa_thaid_rp_authorization_approval');

    const ready = evaluateIdentityVerificationReadiness(FULL_THAID_ENV);
    expect(ready.enabled).toBe(true);
    expect(ready.mode).toBe('thaid_rp');
    expect(ready.isThaiDConnected).toBe(true);
  });

  it('treats private eKYC vendors as a separate track that never implies ThaID connectivity', () => {
    const vendorReady = evaluateIdentityVerificationReadiness({
      IDENTITY_VERIFICATION_MODE: 'ekyc_vendor',
      EKYC_VENDOR_APPROVED: 'true',
      EKYC_VENDOR_NAME: 'SampleVendor',
      EKYC_API_BASE_URL: 'https://api.vendor.example.com',
      EKYC_API_KEY: 'vendor-key',
      IDENTITY_HASH_PEPPER: 'super-secret-pepper-for-tests-1234',
    });
    expect(vendorReady.enabled).toBe(true);
    expect(vendorReady.mode).toBe('ekyc_vendor');
    expect(vendorReady.isThaiDConnected).toBe(false);
  });

  it('minimizes verified claims to salted hashes and age 20 and older boolean without retaining raw national ID', () => {
    const rawPid = '1101700203451';
    const pepper = 'super-secret-pepper-for-tests-1234';
    const now = new Date('2026-12-27T00:00:00Z');

    const adult = minimizeVerifiedIdentityClaims(
      { providerSubject: 'sub-abc', nationalId: rawPid, birthdate: '2000-05-15' },
      pepper,
      now,
    );
    const adultAgain = minimizeVerifiedIdentityClaims(
      { providerSubject: 'sub-abc', nationalId: '1-1017-00203-45-1', birthdate: '2000-05-15' },
      pepper,
      now,
    );

    expect(adult.isAge20Plus).toBe(true);
    expect(adult.birthYear).toBe(2000);
    expect(adult.duplicateSignalHash).toBe(adultAgain.duplicateSignalHash);
    expect(JSON.stringify(adult)).not.toContain(rawPid);
    expect(JSON.stringify(adult)).not.toContain('2000-05-15');

    // Exact boundary: turns 20 on 2026-12-27 -> accepted
    const exact20 = minimizeVerifiedIdentityClaims(
      { providerSubject: 'sub-20', nationalId: '1101700203453', birthdate: '2006-12-27' },
      pepper,
      now,
    );
    expect(exact20.isAge20Plus).toBe(true);

    // Exact boundary: still 19 on 2026-12-27 (turns 20 tomorrow) -> rejected
    const age19 = minimizeVerifiedIdentityClaims(
      { providerSubject: 'sub-19', nationalId: '1101700203454', birthdate: '2006-12-28' },
      pepper,
      now,
    );
    expect(age19.isAge20Plus).toBe(false);

    const minor = minimizeVerifiedIdentityClaims(
      { providerSubject: 'sub-minor', nationalId: '1101700203452', birthdate: '2010-01-01' },
      pepper,
      now,
    );
    expect(minor.isAge20Plus).toBe(false);
  });

  it('creates PKCE S256 authorization URL when ThaID RP is authorized and blocks callback on state mismatch', async () => {
    const pkce = createPkceChallenge();
    expect(pkce.codeChallengeMethod).toBe('S256');
    expect(pkce.codeVerifier.length).toBeGreaterThanOrEqual(32);

    // Closed by default
    const closedCb = await identityCallback(
      new Request('https://tobdee.netlify.app/api/v1/identity/callback?code=abc&state=xyz'),
    );
    expect(closedCb.status).toBe(503);

    // Enable ThaID RP in test env
    for (const [k, v] of Object.entries(FULL_THAID_ENV)) {
      vi.stubEnv(k, v);
    }

    const res = await createIdentitySession(
      new Request('http://localhost:3000/api/v1/identity/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ callbackUrl: 'http://localhost:3000/kyc' }),
      }),
    );
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(json.data.mode).toBe('thaid_rp');
    expect(json.data.isMock).toBe(false);
    expect(json.data.authorizationUrl).toContain('https://imauth.bora.dopa.go.th/api/v2/oauth2/auth/');
    expect(json.data.authorizationUrl).toContain('code_challenge_method=S256');
    expect(res.headers.get('Set-Cookie')).toContain('tobdee_thaid_pkce=');

    // Callback rejects wrong state with 403
    const badStateCb = await identityCallback(
      new Request('https://tobdee.netlify.app/api/v1/identity/callback?code=abc&state=wrong', {
        headers: {
          cookie:
            'tobdee_thaid_pkce=' +
            Buffer.from(
              JSON.stringify({ state: 'expected', codeVerifier: 'ver' }),
              'utf8',
            ).toString('base64url'),
        },
      }),
    );
    expect(badStateCb.status).toBe(403);
  });

  it('renders IdentityVerificationCard disabled with data-minimization notice and zero forbidden copy', () => {
    const html = renderToStaticMarkup(
      React.createElement(IdentityVerificationCard, {
        readiness: evaluateIdentityVerificationReadiness({}),
        currentStatus: 'unverified',
      }),
    );

    expect(html).toContain('disabled=""');
    expect(html).toContain('การยืนยันตัวตนด้วยบัตรประชาชนถูกปิดไว้ชั่วคราว');
    expect(html).toContain('เกณฑ์อายุ 20 ปีขึ้นไป');
    expect(html).toContain('ไม่จัดเก็บเลขบัตรประชาชนหรือภาพบัตร');
    expect(html).not.toContain('ส่งคำขอยืนยันตัวตนแล้ว');

    const forbidden = [
      'Sandbox',
      'Mock',
      'Mockup',
      'ทดลอง',
      'จำลอง',
      'สมมติ',
      'ยังไม่เปิดให้บริการ',
      'UNCONFIGURED',
    ];
    for (const word of forbidden) {
      expect(html).not.toContain(word);
    }
  });
});
