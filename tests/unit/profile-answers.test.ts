import { describe, expect, it } from 'vitest';
import { PROVINCE_OPTIONS } from '@/modules/profiles/options';
import { decline, suggestedYear, toggleAnswers } from '@/modules/profiles/answers';
import { changedFields } from '@/components/profile-ui/useProfileEditor';
import { respondentProfilePatchSchema } from '@/modules/profiles/schemas';

describe('profile answers', () => {
  it('offers 77 distinct provinces and keeps previous codes', () => {
    expect(PROVINCE_OPTIONS).toHaveLength(77);
    expect(new Set(PROVINCE_OPTIONS.map(o => o.label)).size).toBe(77);
    const codes = PROVINCE_OPTIONS.map(o => o.value);
    expect(new Set(codes).size).toBe(77);
    expect(codes).not.toContain('other');
    expect(codes).toEqual(expect.arrayContaining(['bangkok', 'ayutthaya', 'chonburi', 'bueng_kan']));
  });

  it('does not patch skipped fields or rewrite legacy values', () => {
    const legacy = { province: 'other', gender: null, occupations: ['old_job'], interests: [] };
    expect(changedFields(legacy, { ...legacy, occupations: ['old_job'] })).toEqual({});
    const changes = changedFields<{ province: string; gender: string | null }>(legacy,
      { province: 'other', gender: decline.value });
    expect(changes).toEqual({ gender: decline.value });
    expect(respondentProfilePatchSchema.parse(changes)).toEqual(changes);
  });

  it('distinguishes skipping, declining and clearing answers', () => {
    expect(toggleAnswers(['employee'], decline.value, 5)).toEqual([decline.value]);
    expect(toggleAnswers([decline.value], 'student', 5)).toEqual(['student']);
    expect(toggleAnswers([decline.value], decline.value, 5)).toEqual([]);
    expect(toggleAnswers(['old'], 'new', 1)).toEqual(['old']);
    expect(changedFields<{ province: string | null }>({ province: decline.value }, { province: null }))
      .toEqual({ province: null });
  });

  it('only suggests the year from verified non-mock data', () => {
    const verified = { source: 'provider_kyc', verified: true, isMock: false, birthYear: 1990 };
    expect(suggestedYear(verified)).toBe(1990);
    expect(suggestedYear({ ...verified, verified: false })).toBeNull();
    expect(suggestedYear({ ...verified, isMock: true })).toBeNull();
    expect(suggestedYear({ birthYear: 1990 })).toBeNull();
    expect(suggestedYear(null)).toBeNull();
  });
});
