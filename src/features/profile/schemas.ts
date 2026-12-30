import { z } from 'zod';

export const AGE_BANDS = ['20-24', '25-34', '35-44', '45-54', '55+'] as const;

export const PROVINCES = [
  'กรุงเทพมหานคร',
  'ขอนแก่น',
  'เชียงใหม่',
  'นครราชสีมา',
  'สงขลา',
  'ชลบุรี',
  'ภูเก็ต',
  'อื่น ๆ',
] as const;

export const GENDERS = ['ไม่ระบุ', 'หญิง', 'ชาย', 'ทางเลือกอื่น'] as const;

export const OCCUPATIONS = [
  'นักศึกษา',
  'พนักงานบริษัทเอกชน',
  'ข้าราชการ / พนักงานรัฐ',
  'เจ้าของกิจการ / อาชีพอิสระ',
  'อื่น ๆ',
] as const;

export const EDUCATIONS = [
  'มัธยมศึกษาหรือเทียบเท่า',
  'ปวช. / ปวส. / อนุปริญญา',
  'ปริญญาตรี',
  'สูงกว่าปริญญาตรี',
  'ไม่ระบุ',
] as const;

export const INCOME_BANDS = [
  'ต่ำกว่า 15,000 บาท',
  '15,000 - 30,000 บาท',
  '30,001 - 50,000 บาท',
  '50,001 บาทขึ้นไป',
  'ไม่ระบุ',
] as const;

export const respondentProfileSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, 'กรุณากรอกชื่อที่แสดงอย่างน้อย 2 ตัวอักษร')
    .max(100, 'ชื่อที่แสดงต้องไม่เกิน 100 ตัวอักษร'),
  ageBand: z.enum(AGE_BANDS, {
    errorMap: () => ({ message: 'กรุณาเลือกช่วงอายุที่ถูกต้อง' }),
  }),
  gender: z.string().trim().min(1, 'กรุณาเลือกเพศ').max(50),
  province: z.string().trim().min(1, 'กรุณาเลือกจังหวัด/พื้นที่').max(100),
  occupation: z.string().trim().min(1, 'กรุณาเลือกอาชีพ').max(100),
  education: z.string().trim().max(100).optional().default('ไม่ระบุ'),
  incomeBand: z.string().trim().max(100).optional().default('ไม่ระบุ'),
  is18PlusDeclared: z.literal(true, {
    errorMap: () => ({ message: 'ผู้ใช้งานต้องยืนยันว่ามีอายุ 20 ปีบริบูรณ์ขึ้นไป (บรรลุนิติภาวะ)' }),
  }),
});

export type RespondentProfileInput = z.infer<typeof respondentProfileSchema>;
