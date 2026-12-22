import { z } from "zod";
import { FLAG_REASON_CODES } from "@/modules/quality/lifecycle";

export const collectorFlagResponseSchema = z
  .object({
    reason_code: z.enum(FLAG_REASON_CODES),
    note: z
      .string()
      .trim()
      .min(5, "กรุณาระบุรายละเอียดประกอบอย่างน้อย 5 ตัวอักษร")
      .max(500, "รายละเอียดต้องไม่เกิน 500 ตัวอักษร"),
  })
  .strict();

export const respondentAppealSchema = z
  .object({
    statement: z
      .string()
      .trim()
      .min(10, "กรุณาระบุเหตุผลในการอุทธรณ์อย่างน้อย 10 ตัวอักษร")
      .max(1500, "เหตุผลในการอุทธรณ์ต้องไม่เกิน 1,500 ตัวอักษร"),
  })
  .strict();

export type CollectorFlagResponseInput = z.infer<
  typeof collectorFlagResponseSchema
>;
export type RespondentAppealInput = z.infer<typeof respondentAppealSchema>;
