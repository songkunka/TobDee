import { describe, expect, it } from "vitest";
import {
  forgotPasswordSchema,
  resetPasswordSchema,
} from "@/features/auth/schemas";
import { sanitizeNextPath } from "@/lib/routing";
import { verifyCronSecret } from "@/lib/security/cron";
import {
  adminEthicsDocDecisionSchema,
  adminWithdrawalDecisionSchema,
} from "@/modules/admin/schemas";
import {
  collectorFlagResponseSchema,
  respondentAppealSchema,
} from "@/modules/quality/schemas";

describe("Phase 1 Core Loop — Forgot & Reset Password", () => {
  it("accepts valid forgot password email and trims whitespace", () => {
    const res = forgotPasswordSchema.safeParse({ email: "  User@Example.COM " });
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.email).toBe("User@Example.COM");
    }
  });

  it("rejects invalid forgot password email", () => {
    expect(forgotPasswordSchema.safeParse({ email: "not-an-email" }).success).toBe(false);
  });

  it("enforces password strength and matching confirmPassword on reset", () => {
    expect(
      resetPasswordSchema.safeParse({
        password: "Password1",
        confirmPassword: "Password1",
      }).success,
    ).toBe(true);

    // Missing number
    expect(
      resetPasswordSchema.safeParse({
        password: "PasswordOnly",
        confirmPassword: "PasswordOnly",
      }).success,
    ).toBe(false);

    // Mismatch
    expect(
      resetPasswordSchema.safeParse({
        password: "Password1",
        confirmPassword: "Password2",
      }).success,
    ).toBe(false);
  });

  it("allows /reset-password in sanitizeNextPath and falls back to /dashboard for external redirects", () => {
    expect(sanitizeNextPath("/reset-password")).toBe("/reset-password");
    expect(sanitizeNextPath("https://evil.example/reset-password")).toBe("/dashboard");
    expect(sanitizeNextPath("//evil.example")).toBe("/dashboard");
  });
});

describe("Phase 1 Core Loop — Constant-Time Cron Secret Verification", () => {
  const strongSecret = "tobdee_cron_secret_2026_x9k2m7p4";

  it("verifies matching Bearer secret", () => {
    expect(verifyCronSecret(`Bearer ${strongSecret}`, strongSecret)).toBe(true);
    expect(verifyCronSecret(`bearer ${strongSecret}`, strongSecret)).toBe(true);
  });

  it("rejects wrong secret, short secret, or missing Bearer prefix", () => {
    expect(verifyCronSecret("Bearer wrong_secret_value_1234", strongSecret)).toBe(false);
    expect(verifyCronSecret(strongSecret, strongSecret)).toBe(false);
    expect(verifyCronSecret("Bearer short", "short")).toBe(false);
    expect(verifyCronSecret(null, strongSecret)).toBe(false);
    expect(verifyCronSecret(`Bearer ${strongSecret}`, undefined)).toBe(false);
  });
});

describe("Phase 1 Core Loop — Collector Flag & Respondent Appeal Schemas", () => {
  it("validates collector quality flag payload strictly", () => {
    expect(
      collectorFlagResponseSchema.safeParse({
        reason_code: "straight_lining",
        note: "เลือกคำตอบตัวเลือกแรกเหมือนกันครบทุกข้อ",
      }).success,
    ).toBe(true);

    expect(
      collectorFlagResponseSchema.safeParse({
        reason_code: "unknown_code",
        note: "เหตุผลยาวพอแล้ว",
      }).success,
    ).toBe(false);

    expect(
      collectorFlagResponseSchema.safeParse({
        reason_code: "speeding_extreme",
        note: "สั้น",
      }).success,
    ).toBe(false);

    expect(
      collectorFlagResponseSchema.safeParse({
        reason_code: "speeding_extreme",
        note: "เหตุผลครบถ้วน",
        extra: true,
      }).success,
    ).toBe(false);
  });

  it("validates respondent appeal statement bounds", () => {
    expect(
      respondentAppealSchema.safeParse({
        statement: "ฉันอ่านคำถามทุกข้ออย่างตั้งใจและตอบตามประสบการณ์จริง",
      }).success,
    ).toBe(true);

    expect(
      respondentAppealSchema.safeParse({
        statement: "สั้นไป",
      }).success,
    ).toBe(false);
  });
});

describe("Phase 1 Core Loop — Admin Ethics & Withdrawal Decision Schemas", () => {
  it("validates ethics document review payloads", () => {
    expect(
      adminEthicsDocDecisionSchema.safeParse({
        decision: "VERIFIED",
        reason: "ตรวจสอบเลขที่หนังสือรับรองและวันที่หมดอายุตรงตามสถาบัน",
        expiry_date: "2027-12-31",
      }).success,
    ).toBe(true);

    expect(
      adminEthicsDocDecisionSchema.safeParse({
        decision: "VERIFIED",
        reason: "ผ่านการตรวจ",
        expiry_date: "31/12/2027",
      }).success,
    ).toBe(false);
  });

  it("requires transfer_ref on COMPLETE and failure_reason on FAIL", () => {
    expect(
      adminWithdrawalDecisionSchema.safeParse({
        decision: "START_PROCESSING",
      }).success,
    ).toBe(true);

    expect(
      adminWithdrawalDecisionSchema.safeParse({
        decision: "COMPLETE",
        transfer_ref: "KTB-20261222-00194",
      }).success,
    ).toBe(true);

    expect(
      adminWithdrawalDecisionSchema.safeParse({
        decision: "COMPLETE",
      }).success,
    ).toBe(false);

    expect(
      adminWithdrawalDecisionSchema.safeParse({
        decision: "FAIL",
        failure_reason: "ชื่อบัญชีธนาคารไม่ตรงกับข้อมูลยืนยันตัวตน",
      }).success,
    ).toBe(true);

    expect(
      adminWithdrawalDecisionSchema.safeParse({
        decision: "FAIL",
      }).success,
    ).toBe(false);
  });
});
