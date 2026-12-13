import { describe, expect, it } from 'vitest';
import {
  registerSchema,
  sanitizeNextPath,
  selfServiceRoleSchema,
} from '@/features/auth/schemas';
import { respondentProfileSchema } from '@/features/profile/schemas';

describe('Auth & Role Schemas', () => {
  it('requires separate terms and privacy acceptance on registration', () => {
    const missingPrivacy = registerSchema.safeParse({
      displayName: 'สมชาย',
      email: 'somchai@example.com',
      password: 'Password123',
      acceptTerms: true,
      acknowledgePrivacy: false,
    });
    expect(missingPrivacy.success).toBe(false);

    const valid = registerSchema.safeParse({
      displayName: 'สมชาย',
      email: 'somchai@example.com',
      password: 'Password123',
      acceptTerms: true,
      acknowledgePrivacy: true,
    });
    expect(valid.success).toBe(true);
  });

  it('rejects privileged back-office roles in self-service role selection', () => {
    expect(selfServiceRoleSchema.safeParse('respondent').success).toBe(true);
    expect(selfServiceRoleSchema.safeParse('researcher').success).toBe(true);
    expect(selfServiceRoleSchema.safeParse('admin').success).toBe(false);
    expect(selfServiceRoleSchema.safeParse('reviewer').success).toBe(false);
    expect(selfServiceRoleSchema.safeParse('finance_operator').success).toBe(false);
  });

  it('sanitizes open redirect nextPath values', () => {
    expect(sanitizeNextPath('/respondent')).toBe('/respondent');
    expect(sanitizeNextPath('https://evil.example')).toBe('/choose-role');
    expect(sanitizeNextPath('//evil.example')).toBe('/choose-role');
  });
});

describe('Respondent Profile Schema', () => {
  it('requires 18+ declaration and valid age band', () => {
    const underage = respondentProfileSchema.safeParse({
      displayName: 'ผู้ทดสอบ',
      ageBand: '25-34',
      gender: 'ไม่ระบุ',
      province: 'ขอนแก่น',
      occupation: 'นักศึกษา',
      is18PlusDeclared: false,
    });
    expect(underage.success).toBe(false);

    const valid = respondentProfileSchema.safeParse({
      displayName: 'ผู้ทดสอบ',
      ageBand: '25-34',
      gender: 'ไม่ระบุ',
      province: 'ขอนแก่น',
      occupation: 'นักศึกษา',
      is18PlusDeclared: true,
    });
    expect(valid.success).toBe(true);
  });
});
