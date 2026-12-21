import { describe, expect, it } from 'vitest';
import {
  EDUCATION_OPTIONS,
  INTEREST_OPTIONS,
  OCCUPATION_OPTIONS,
  PROVINCE_OPTIONS,
  PROVINCE_TO_REGION,
  REGION_OPTIONS,
  regionForProvince,
} from '@/modules/profiles/options';
import { decline, suggestedYear, toggleAnswers } from '@/modules/profiles/answers';
import { changedFields } from '@/components/profile-ui/useProfileEditor';
import {
  calculateRespondentCompletion,
  evaluateMatchingProfileCooldown,
  formatThaiBirthDate,
  MATCHING_PROFILE_COOLDOWN_MS,
} from '@/modules/profiles/completion';
import { respondentProfilePatchSchema } from '@/modules/profiles/schemas';

describe('profile answers', () => {
  it('offers 77 distinct provinces, maps every province to a valid region, and keeps previous codes', () => {
    expect(PROVINCE_OPTIONS).toHaveLength(77);
    expect(new Set(PROVINCE_OPTIONS.map((o) => o.label)).size).toBe(77);
    const codes = PROVINCE_OPTIONS.map((o) => o.value);
    expect(new Set(codes).size).toBe(77);
    expect(codes).not.toContain('other');
    expect(codes).toEqual(
      expect.arrayContaining(['bangkok', 'ayutthaya', 'chonburi', 'bueng_kan']),
    );

    const validRegions = new Set(REGION_OPTIONS.map((r) => r.value));
    expect(Object.keys(PROVINCE_TO_REGION)).toHaveLength(77);
    for (const code of codes) {
      const region = regionForProvince(code);
      expect(region, `Missing region for ${code}`).toBeTruthy();
      expect(validRegions.has(region!)).toBe(true);
    }
    expect(regionForProvince('pathum_thani')).toBe('bangkok_metro');
    expect(regionForProvince('khon_kaen')).toBe('northeast');
  });

  it('orders options cleanly without 18+ phrasing and places other at the end', () => {
    for (const opt of OCCUPATION_OPTIONS) {
      expect(opt.label).not.toContain('18+');
    }
    expect(EDUCATION_OPTIONS.at(-1)?.value).toBe('other');
    expect(INTEREST_OPTIONS.at(-1)?.value).toBe('other');
    expect(OCCUPATION_OPTIONS.at(-1)?.value).toBe('other');
  });

  it('computes matching completion without requiring display_alias', () => {
    const complete = calculateRespondentCompletion({
      gender: 'male',
      province: 'pathum_thani',
      education_level: 'bachelor',
      occupations: ['employee'],
      income_range: '20001_35000',
      interests: ['technology'],
    });
    expect(complete.percent).toBe(100);
    expect(complete.missingOptionalSections).toEqual([]);
  });

  it('formats Thai Gregorian birth dates and validates extended profile patch fields', () => {
    expect(formatThaiBirthDate('2000-05-15')).toBe('15 พฤษภาคม ค.ศ. 2000');
    expect(formatThaiBirthDate('invalid')).toBeNull();

    const parsed = respondentProfilePatchSchema.safeParse({
      birth_date: '2000-05-15',
      marital_status: 'single',
      residence_type: 'urban',
      household_size: '3_4',
      province: 'pathum_thani',
    });
    expect(parsed.success).toBe(true);
  });

  it('enforces a 24-hour cooldown between matching profile updates', () => {
    const base = Date.parse('2026-12-21T10:00:00.000Z');
    expect(evaluateMatchingProfileCooldown(null, base).locked).toBe(false);

    const after1h = evaluateMatchingProfileCooldown(
      '2026-12-21T10:00:00.000Z',
      base + 60 * 60 * 1000,
    );
    expect(after1h.locked).toBe(true);
    expect(after1h.remainingLabel).toBe('23 ชั่วโมง');
    expect(after1h.nextAllowedLabel).toBeTruthy();

    const after24h = evaluateMatchingProfileCooldown(
      '2026-12-21T10:00:00.000Z',
      base + MATCHING_PROFILE_COOLDOWN_MS,
    );
    expect(after24h.locked).toBe(false);
    expect(after24h.remainingMs).toBe(0);
  });

  it('does not patch skipped fields or rewrite legacy values', () => {
    const legacy = {
      province: 'other',
      gender: null,
      occupations: ['old_job'],
      interests: [],
    };
    expect(changedFields(legacy, { ...legacy, occupations: ['old_job'] })).toEqual(
      {},
    );
    const changes = changedFields<{ province: string; gender: string | null }>(
      legacy,
      { province: 'other', gender: decline.value },
    );
    expect(changes).toEqual({ gender: decline.value });
    expect(respondentProfilePatchSchema.parse(changes)).toEqual(changes);
  });

  it('distinguishes skipping, declining and clearing answers', () => {
    expect(toggleAnswers(['employee'], decline.value, 5)).toEqual([decline.value]);
    expect(toggleAnswers([decline.value], 'student', 5)).toEqual(['student']);
    expect(toggleAnswers([decline.value], decline.value, 5)).toEqual([]);
    expect(toggleAnswers(['old'], 'new', 1)).toEqual(['old']);
    expect(
      changedFields<{ province: string | null }>(
        { province: decline.value },
        { province: null },
      ),
    ).toEqual({ province: null });
  });

  it('only suggests the year from verified non-mock data', () => {
    const verified = {
      source: 'provider_kyc',
      verified: true,
      isMock: false,
      birthYear: 1990,
    };
    expect(suggestedYear(verified)).toBe(1990);
    expect(suggestedYear({ ...verified, verified: false })).toBeNull();
    expect(suggestedYear({ ...verified, isMock: true })).toBeNull();
    expect(suggestedYear({ birthYear: 1990 })).toBeNull();
    expect(suggestedYear(null)).toBeNull();
  });
});
