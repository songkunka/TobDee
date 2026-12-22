import { describe, expect, it } from "vitest";
import {
  buildScopedIdempotencyKey,
  isStrictAvatarPath,
  isStrictEthicsDocPath,
  neutralizeSpreadsheetCell,
} from "@/lib/security/hardening";
import { canTransitionResponseStatus } from "@/modules/quality/lifecycle";

const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";
const FILE_UUID = "33333333-3333-4333-8333-333333333333";

describe("P0 security hardening helpers", () => {
  describe("H-03: neutralizeSpreadsheetCell", () => {
    it("prefixes dangerous formula triggers with a single quote", () => {
      expect(neutralizeSpreadsheetCell('=HYPERLINK("https://evil.test","click")')).toBe(
        '\'=HYPERLINK("https://evil.test","click")',
      );
      expect(neutralizeSpreadsheetCell("+1+1")).toBe("'+1+1");
      expect(neutralizeSpreadsheetCell("-2+3")).toBe("'-2+3");
      expect(neutralizeSpreadsheetCell("@SUM(A1:A2)")).toBe("'@SUM(A1:A2)");
      expect(neutralizeSpreadsheetCell("   =cmd|' /C calc'!A0")).toBe(
        "'   =cmd|' /C calc'!A0",
      );
      expect(neutralizeSpreadsheetCell("\t=1+1")).toBe("'\t=1+1");
      expect(neutralizeSpreadsheetCell("\r=1+1")).toBe("'\r=1+1");
    });

    it("leaves normal text, Thai strings, numbers, and empty values untouched", () => {
      expect(neutralizeSpreadsheetCell("ชอบกาแฟคั่วกลาง")).toBe("ชอบกาแฟคั่วกลาง");
      expect(neutralizeSpreadsheetCell("Hello world = ok")).toBe("Hello world = ok");
      expect(neutralizeSpreadsheetCell(42)).toBe("42");
      expect(neutralizeSpreadsheetCell(null)).toBe("");
      expect(neutralizeSpreadsheetCell(undefined)).toBe("");
    });
  });

  describe("H-01: isStrictAvatarPath", () => {
    it("accepts only exact <userId>/avatar.<ext> for webp/jpg/png", () => {
      expect(isStrictAvatarPath(`${USER_A}/avatar.webp`, USER_A)).toBe(true);
      expect(isStrictAvatarPath(`${USER_A}/avatar.jpg`, USER_A)).toBe(true);
      expect(isStrictAvatarPath(`${USER_A}/avatar.png`, USER_A)).toBe(true);
    });

    it("rejects percent-encoded traversal, raw traversal, wrong user, and unsafe extensions", () => {
      expect(
        isStrictAvatarPath(`${USER_A}/%2e%2e/${USER_B}/avatar.webp`, USER_A),
      ).toBe(false);
      expect(
        isStrictAvatarPath(`${USER_A}/../${USER_B}/avatar.webp`, USER_A),
      ).toBe(false);
      expect(isStrictAvatarPath(`${USER_B}/avatar.webp`, USER_A)).toBe(false);
      expect(isStrictAvatarPath(`${USER_A}/avatar.svg`, USER_A)).toBe(false);
      expect(isStrictAvatarPath(`${USER_A}/nested/avatar.png`, USER_A)).toBe(false);
      expect(isStrictAvatarPath(null, USER_A)).toBe(false);
    });
  });

  describe("H-05: isStrictEthicsDocPath", () => {
    it("accepts only <projectId>/<uuid>.(pdf|png|jpg|jpeg)", () => {
      expect(isStrictEthicsDocPath(`${USER_A}/${FILE_UUID}.pdf`, USER_A)).toBe(true);
      expect(isStrictEthicsDocPath(`${USER_A}/${FILE_UUID}.jpeg`, USER_A)).toBe(true);
    });

    it("rejects cross-project paths, traversal, and non-document extensions", () => {
      expect(isStrictEthicsDocPath(`${USER_B}/${FILE_UUID}.pdf`, USER_A)).toBe(false);
      expect(
        isStrictEthicsDocPath(`${USER_A}/%2e%2e/${USER_B}/${FILE_UUID}.pdf`, USER_A),
      ).toBe(false);
      expect(isStrictEthicsDocPath(`${USER_A}/${FILE_UUID}.html`, USER_A)).toBe(false);
      expect(isStrictEthicsDocPath(`${USER_A}/not-a-uuid.pdf`, USER_A)).toBe(false);
    });
  });

  describe("C-01: buildScopedIdempotencyKey", () => {
    it("isolates identical client keys across different users", () => {
      const keyA = buildScopedIdempotencyKey(USER_A, "wd-12345");
      const keyB = buildScopedIdempotencyKey(USER_B, "wd-12345");
      expect(keyA).toBe(`${USER_A}:wd-12345`);
      expect(keyB).toBe(`${USER_B}:wd-12345`);
      expect(keyA).not.toBe(keyB);
    });

    it("rejects empty, oversized, or control-character keys", () => {
      expect(buildScopedIdempotencyKey(USER_A, "")).toBeNull();
      expect(buildScopedIdempotencyKey(USER_A, "   ")).toBeNull();
      expect(buildScopedIdempotencyKey(USER_A, "a".repeat(101))).toBeNull();
      expect(buildScopedIdempotencyKey(USER_A, "key\nwith-newline")).toBeNull();
      expect(buildScopedIdempotencyKey("not-a-uuid", "valid-key")).toBeNull();
    });
  });

  describe("H-04 / M-02: appeal deadline enforcement on REJECTED_APPEALABLE -> REJECTED_FINAL", () => {
    it("blocks premature finalization while appeal window is still open or unnotified", () => {
      const now = new Date("2026-12-21T12:00:00.000Z");
      const futureDeadline = "2026-12-24T12:00:00.000Z";

      expect(
        canTransitionResponseStatus({
          from: "REJECTED_APPEALABLE",
          to: "REJECTED_FINAL",
          actorRole: "admin",
          appealDeadlineAt: null,
          now,
        }),
      ).toEqual({ allowed: false, reason: "appeal_notification_pending" });

      expect(
        canTransitionResponseStatus({
          from: "REJECTED_APPEALABLE",
          to: "REJECTED_FINAL",
          actorRole: "admin",
          appealDeadlineAt: futureDeadline,
          now,
        }),
      ).toEqual({ allowed: false, reason: "appeal_window_still_open" });
    });

    it("allows finalization once the appeal deadline has passed", () => {
      const now = new Date("2026-12-25T12:00:00.000Z");
      const pastDeadline = "2026-12-24T12:00:00.000Z";

      expect(
        canTransitionResponseStatus({
          from: "REJECTED_APPEALABLE",
          to: "REJECTED_FINAL",
          actorRole: "admin",
          appealDeadlineAt: pastDeadline,
          now,
        }),
      ).toEqual({ allowed: true });
    });
  });
});
