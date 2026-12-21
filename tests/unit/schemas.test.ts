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

  it('validates minimum age 18+ via birth date in onboarding', () => {
    expect(evaluateBirthDateEligibility('2012-05-15').eligible).toBe(false);
    expect(evaluateBirthDateEligibility('2000-05-15').eligible).toBe(true);
  });

  it('sanitizes open redirect nextPath values to /dashboard', () => {
    expect(sanitizeNextPath('/surveys')).toBe('/surveys');
    expect(sanitizeNextPath('https://evil.example')).toBe('/dashboard');
    expect(sanitizeNextPath('//evil.example')).toBe('/dashboard');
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
