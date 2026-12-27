import { z } from 'zod';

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

export const PASSWORD_RULES = [
  {
    id: 'minLength',
    label: 'มีความยาวอย่างน้อย 8 ตัวอักษร',
    test: (value: string) => value.length >= 8,
  },
  {
    id: 'hasLetter',
    label: 'มีตัวอักษรภาษาอังกฤษอย่างน้อย 1 ตัว (A–Z หรือ a–z)',
    test: (value: string) => /[A-Za-z]/.test(value),
  },
  {
    id: 'hasNumber',
    label: 'มีตัวเลขอย่างน้อย 1 ตัว (0–9)',
    test: (value: string) => /\d/.test(value),
  },
] as const;

export function evaluatePasswordRules(password: string) {
  return PASSWORD_RULES.map((rule) => ({
    id: rule.id,
    label: rule.label,
    met: rule.test(password),
  }));
}

export const emailFieldSchema = z
  .string()
  .trim()
  .min(1, 'กรุณากรอกอีเมล')
  .email('รูปแบบอีเมลไม่ถูกต้อง');

export function validateEmailInput(value: string): string | null {
  const result = emailFieldSchema.safeParse(value);
  if (result.success) return null;
  return result.error.issues[0]?.message ?? 'รูปแบบอีเมลไม่ถูกต้อง';
}

export const registerSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, 'กรุณากรอกชื่ออย่างน้อย 2 ตัวอักษร')
    .max(100, 'ชื่อต้องไม่เกิน 100 ตัวอักษร'),
  email: z.string().trim().email('รูปแบบอีเมลไม่ถูกต้อง'),
  password: z
    .string()
    .min(8, 'รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร')
    .regex(/[A-Za-z]/, 'รหัสผ่านต้องมีตัวอักษรภาษาอังกฤษอย่างน้อย 1 ตัว')
    .regex(/\d/, 'รหัสผ่านต้องมีตัวเลขอย่างน้อย 1 ตัว'),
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

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('รูปแบบอีเมลไม่ถูกต้อง'),
});

export const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, 'รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร')
      .regex(/[A-Za-z]/, 'รหัสผ่านต้องมีตัวอักษรภาษาอังกฤษอย่างน้อย 1 ตัว')
      .regex(/\d/, 'รหัสผ่านต้องมีตัวเลขอย่างน้อย 1 ตัว'),
    confirmPassword: z.string().min(1, 'กรุณายืนยันรหัสผ่านใหม่'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'รหัสผ่านทั้งสองช่องไม่ตรงกัน',
    path: ['confirmPassword'],
  });

export { sanitizeNextPath } from '@/lib/routing';
