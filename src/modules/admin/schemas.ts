import { z } from "zod";

export const adminEthicsDocDecisionSchema = z
  .object({
    decision: z.enum(["VERIFIED", "NEEDS_REVISION", "REJECTED"]),
    reason: z
      .string()
      .trim()
      .min(3, "กรุณาระบุเหตุผลการพิจารณาอย่างน้อย 3 ตัวอักษร")
      .max(1000, "เหตุผลการพิจารณาต้องไม่เกิน 1,000 ตัวอักษร"),
    expiry_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "รูปแบบวันที่หมดอายุต้องเป็น YYYY-MM-DD")
      .optional()
      .nullable(),
  })
  .strict();

export const adminWithdrawalDecisionSchema = z
  .object({
    decision: z.enum(["START_PROCESSING", "COMPLETE", "FAIL"]),
    transfer_ref: z.string().trim().max(120).optional(),
    failure_reason: z.string().trim().max(500).optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.decision === "COMPLETE" && (!val.transfer_ref || val.transfer_ref.length < 3)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["transfer_ref"],
        message: "กรุณาระบุหมายเลขอ้างอิงการโอนอย่างน้อย 3 ตัวอักษร",
      });
    }
    if (val.decision === "FAIL" && (!val.failure_reason || val.failure_reason.length < 3)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["failure_reason"],
        message: "กรุณาระบุสาเหตุที่การโอนไม่สำเร็จอย่างน้อย 3 ตัวอักษร",
      });
    }
  });

export const adminErasureExecuteSchema = z
  .object({
    confirm_note: z.string().trim().max(500).optional(),
  })
  .strict();
