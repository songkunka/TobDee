import { describe, expect, it } from 'vitest';
import { decidePostAuthRoute } from '@/lib/routing';

describe('decidePostAuthRoute', () => {
  it('routes first-time user without roles to /choose-role', () => {
    expect(
      decidePostAuthRoute({
        roles: [],
        respondentOnboarded: false,
        researcherOnboarded: false,
      }),
    ).toBe('/choose-role');
  });

  it('routes back-office only user to /admin', () => {
    expect(
      decidePostAuthRoute({
        roles: ['admin'],
        respondentOnboarded: false,
        researcherOnboarded: false,
      }),
    ).toBe('/admin');
  });

  it('routes respondent who has not finished onboarding to /onboarding/respondent', () => {
    expect(
      decidePostAuthRoute({
        roles: ['respondent'],
        respondentOnboarded: false,
        researcherOnboarded: false,
      }),
    ).toBe('/onboarding/respondent');
  });

  it('routes returning onboarded respondent directly to /respondent/home', () => {
    expect(
      decidePostAuthRoute({
        roles: ['respondent'],
        respondentOnboarded: true,
        researcherOnboarded: false,
      }),
    ).toBe('/respondent/home');
  });

  it('respects active role cookie when user holds both roles', () => {
    expect(
      decidePostAuthRoute({
        roles: ['respondent', 'researcher'],
        activeRoleCookie: 'researcher',
        respondentOnboarded: true,
        researcherOnboarded: true,
      }),
    ).toBe('/researcher/home');

    expect(
      decidePostAuthRoute({
        roles: ['respondent', 'researcher'],
        activeRoleCookie: 'researcher',
        respondentOnboarded: true,
        researcherOnboarded: false,
      }),
    ).toBe('/onboarding/researcher');
  });

  it('ignores auth-entry preferredNext paths such as /login or /choose-role', () => {
    expect(
      decidePostAuthRoute({
        roles: ['respondent'],
        respondentOnboarded: true,
        researcherOnboarded: false,
        preferredNext: '/login',
      }),
    ).toBe('/respondent/home');

    expect(
      decidePostAuthRoute({
        roles: ['respondent'],
        respondentOnboarded: true,
        researcherOnboarded: false,
        preferredNext: '/choose-role',
      }),
    ).toBe('/respondent/home');
  });

  it('respects authorized preferredNext workspace deep links', () => {
    expect(
      decidePostAuthRoute({
        roles: ['respondent'],
        respondentOnboarded: true,
        researcherOnboarded: false,
        preferredNext: '/respondent/kyc',
      }),
    ).toBe('/respondent/kyc');

    expect(
      decidePostAuthRoute({
        roles: ['respondent'],
        respondentOnboarded: true,
        researcherOnboarded: false,
        preferredNext: '/researcher/projects',
      }),
    ).toBe('/respondent/home');
  });
});
