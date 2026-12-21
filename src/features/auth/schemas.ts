import { z } from 'zod';
import { evaluateBirthDateEligibility } from '@/modules/profiles/completion';

export const BACK_OFFICE_ROLES = [
  'admin',
  'reviewer',
  'finance_operator',
  'ethics_reviewer',
] as const;

export const ALL_ROLES = [
  'user',
  ...BACK_OFFICE_ROLES,
] as const;
export type AppRole = (typeof ALL_ROLES)[number];

export const registerSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, 'กรุณากรอกชื่ออย่างน้อย 2 ตัวอักษร')
    .max(100, 'ชื่อต้องไม่เกิน 100 ตัวอักษร'),
  birthDate: z
    .string()
    .trim()
    .superRefine((value, ctx) => {
      const check = evaluateBirthDateEligibility(value);
      if (!check.valid) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'กรุณาระบุวัน/เดือน/ปีเกิด (ค.ศ.) ให้ถูกต้อง',
        });
        return;
      }
      if (!check.eligible) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'ขออภัย เว็บไซต์นี้เปิดให้บริการเฉพาะผู้ที่มีอายุ 18 ปีขึ้นไปเท่านั้น',
        });
      }
    }),
  email: z.string().trim().email('รูปแบบอีเมลไม่ถูกต้อง'),
  password: z.string().min(8, 'รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร'),
  acceptTerms: z.literal(true, {
    errorMap: () => ({ message: 'กรุณายอมรับข้อกำหนดการใช้งาน' }),
  }),
  acknowledgePrivacy: z.literal(true, {
    errorMap: () => ({ message: 'กรุณารับทราบประกาศความเป็นส่วนตัว' }),
  }),
  marketingOptIn: z.boolean().optional().default(false),
});

export const loginSchema = z.object({
  email: z.string().trim().email('รูปแบบอีเมลไม่ถูกต้อง'),
  password: z.string().min(1, 'กรุณากรอกรหัสผ่าน'),
  nextPath: z.string().optional().default('/dashboard'),
});

export { sanitizeNextPath } from '@/lib/routing';
