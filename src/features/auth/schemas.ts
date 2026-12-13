import { z } from 'zod';

export const SELF_SERVICE_ROLES = ['respondent', 'researcher'] as const;
export type SelfServiceRole = (typeof SELF_SERVICE_ROLES)[number];

export const ALL_ROLES = [
  'respondent',
  'researcher',
  'admin',
  'reviewer',
  'finance_operator',
] as const;
export type AppRole = (typeof ALL_ROLES)[number];

export const registerSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, 'กรุณากรอกชื่ออย่างน้อย 2 ตัวอักษร')
    .max(100, 'ชื่อต้องไม่เกิน 100 ตัวอักษร'),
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
  nextPath: z.string().optional().default('/choose-role'),
});

export const selfServiceRoleSchema = z.enum(SELF_SERVICE_ROLES, {
  errorMap: () => ({ message: 'สามารถเลือกได้เฉพาะบทบาทผู้ตอบหรือผู้วิจัยเท่านั้น' }),
});

export function sanitizeNextPath(nextPath: string | undefined): string {
  if (!nextPath) return '/choose-role';
  if (nextPath.startsWith('/') && !nextPath.startsWith('//')) {
    return nextPath;
  }
  return '/choose-role';
}
