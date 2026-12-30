import { describe, expect, it } from 'vitest';
import {
  registerSchema,
  sanitizeNextPath,
} from '@/features/auth/schemas';
import { respondentProfileSchema } from '@/features/profile/schemas';
import { evaluateBirthDateEligibility } from '@/modules/profiles/completion';
import { createProjectSchema } from '@/modules/surveys/schemas';

describe('Auth & Routing Schemas', () => {
  it('requires separate terms, privacy acceptance, and strong password on registration', () => {
    const missingPrivacy = registerSchema.safeParse({
      displayName: 'สมชาย',
      email: 'somchai@example.com',
      password: 'Password123',
      acceptTerms: true,
      acknowledgePrivacy: false,
    });
    expect(missingPrivacy.success).toBe(false);

    const weakPassword = registerSchema.safeParse({
      displayName: 'สมชาย',
      email: 'somchai@example.com',
      password: 'passwordonly',
      acceptTerms: true,
      acknowledgePrivacy: true,
    });
    expect(weakPassword.success).toBe(false);

    const valid = registerSchema.safeParse({
      displayName: 'สมชาย',
      email: 'somchai@example.com',
      password: 'Password123',
      acceptTerms: true,
      acknowledgePrivacy: true,
    });
    expect(valid.success).toBe(true);
  });

  it('validates minimum age 20 via birth date in onboarding (19 rejected, 20 accepted)', () => {
    const now = new Date('2026-12-27T00:00:00Z');
    expect(evaluateBirthDateEligibility('2012-05-15', undefined, now).eligible).toBe(false);
    expect(evaluateBirthDateEligibility('2007-05-15', undefined, now).eligible).toBe(false);
    expect(evaluateBirthDateEligibility('2006-12-28', undefined, now).eligible).toBe(false);
    expect(evaluateBirthDateEligibility('2006-12-27', undefined, now).eligible).toBe(true);
    expect(evaluateBirthDateEligibility('2000-05-15', undefined, now).eligible).toBe(true);
  });

  it('sanitizes open redirect nextPath values to /dashboard', () => {
    expect(sanitizeNextPath('/surveys')).toBe('/surveys');
    expect(sanitizeNextPath('https://evil.example')).toBe('/dashboard');
    expect(sanitizeNextPath('//evil.example')).toBe('/dashboard');
  });
});

describe('Respondent Profile Schema', () => {
  it('requires age 20 and older declaration and valid adult age band', () => {
    const underage = respondentProfileSchema.safeParse({
      displayName: 'ผู้ทดสอบ',
      ageBand: '25-34',
      gender: 'ไม่ระบุ',
      province: 'ขอนแก่น',
      occupation: 'นักศึกษา',
      is18PlusDeclared: false,
    });
    expect(underage.success).toBe(false);

    const legacyAgeBand = respondentProfileSchema.safeParse({
      displayName: 'ผู้ทดสอบ',
      ageBand: '18-24',
      gender: 'ไม่ระบุ',
      province: 'ขอนแก่น',
      occupation: 'นักศึกษา',
      is18PlusDeclared: true,
    });
    expect(legacyAgeBand.success).toBe(false);

    const valid = respondentProfileSchema.safeParse({
      displayName: 'ผู้ทดสอบ',
      ageBand: '20-24',
      gender: 'ไม่ระบุ',
      province: 'ขอนแก่น',
      occupation: 'นักศึกษา',
      is18PlusDeclared: true,
    });
    expect(valid.success).toBe(true);
  });
});

describe('Project Schema (Per-Project Research Metadata)', () => {
  it('accepts optional per-project researcher_type, institution_name, and advisor_name', () => {
    const res = createProjectSchema.safeParse({
      title: 'แบบสอบถามพฤติกรรมผู้บริโภค',
      objective: 'เพื่อศึกษาพฤติกรรมการเลือกซื้อสินค้าออนไลน์',
      category: 'consumer_behavior',
      researcher_type: 'student',
      institution_name: 'มหาวิทยาลัยขอนแก่น',
      advisor_name: 'ผศ.ดร.สมชาย ใจดี',
    });
    expect(res.success).toBe(true);
  });
});
