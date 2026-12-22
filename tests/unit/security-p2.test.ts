import { describe, expect, it } from "vitest";
import {
  resolveCanonicalOrigin,
  resolveSafeCallbackUrl,
} from "@/lib/security/hardening";
import { sanitizeForAudit, stripDirectIdentifiers } from "@/lib/security/pii";
import { deriveProjectScopedPseudonym } from "@/lib/security/pseudonym";

const PROJECT_1 = "11111111-1111-4111-8111-111111111111";
const PROJECT_2 = "22222222-2222-4222-8222-222222222222";
const RESPONDENT_PSEUDO = "33333333-3333-4333-8333-333333333333";

describe("P2 security hardening helpers", () => {
  describe("M-04: deriveProjectScopedPseudonym", () => {
    it("is deterministic within one project and distinct across different projects", () => {
      const p1a = deriveProjectScopedPseudonym(PROJECT_1, RESPONDENT_PSEUDO, "test-secret");
      const p1b = deriveProjectScopedPseudonym(PROJECT_1, RESPONDENT_PSEUDO, "test-secret");
      const p2 = deriveProjectScopedPseudonym(PROJECT_2, RESPONDENT_PSEUDO, "test-secret");

      expect(p1a).toMatch(/^rsp_[0-9a-f]{24}$/);
      expect(p1a).toBe(p1b);
      expect(p1a).not.toBe(p2);
      expect(p1a).not.toContain(RESPONDENT_PSEUDO);
    });

    it("returns anonymized when pseudonym_id is null or empty", () => {
      expect(deriveProjectScopedPseudonym(PROJECT_1, null, "test-secret")).toBe("anonymized");
      expect(deriveProjectScopedPseudonym(PROJECT_1, "", "test-secret")).toBe("anonymized");
    });
  });

  describe("L-01: resolveSafeCallbackUrl", () => {
    it("accepts matching HTTPS and loopback HTTP callback URLs", () => {
      expect(
        resolveSafeCallbackUrl(
          "https://tobdee.com/kyc",
          "https://tobdee.com",
          "https://tobdee.com",
        ),
      ).toBe("https://tobdee.com/kyc");

      expect(
        resolveSafeCallbackUrl(
          "http://localhost:3000/kyc",
          "http://localhost:3000",
          "http://localhost:3000",
        ),
      ).toBe("http://localhost:3000/kyc");
    });

    it("rejects javascript:, data:, non-loopback http:, and external origins", () => {
      expect(
        resolveSafeCallbackUrl(
          "javascript:alert(1)",
          "https://tobdee.com",
          "https://tobdee.com",
        ),
      ).toBeNull();

      expect(
        resolveSafeCallbackUrl(
          "data:text/html,<script>alert(1)</script>",
          "https://tobdee.com",
          "https://tobdee.com",
        ),
      ).toBeNull();

      expect(
        resolveSafeCallbackUrl(
          "https://evil.example/kyc",
          "https://tobdee.com",
          "https://tobdee.com",
        ),
      ).toBeNull();

      expect(
        resolveSafeCallbackUrl(
          "http://tobdee.com/kyc",
          "https://tobdee.com",
          "https://tobdee.com",
        ),
      ).toBeNull();
    });
  });

  describe("NV-4: resolveCanonicalOrigin", () => {
    it("anchors to configured NEXT_PUBLIC_SITE_URL instead of spoofed request Host", () => {
      expect(
        resolveCanonicalOrigin(
          "https://evil-spoofed.example/auth/callback?code=123",
          "https://tobdee.com",
        ),
      ).toBe("https://tobdee.com");

      expect(
        resolveCanonicalOrigin(
          "http://localhost:3000/auth/callback?code=123",
          undefined,
        ),
      ).toBe("http://localhost:3000");
    });
  });

  describe("PII hygiene (birth_date & avatar_path)", () => {
    it("strips and redacts birth_date, birthDate, avatar_path, and avatarPath", () => {
      const stripped = stripDirectIdentifiers({
        pseudonym_id: "rsp_123",
        birth_date: "1998-05-15",
        birthDate: "1998-05-15",
        avatar_path: "uid/avatar.webp",
        avatarPath: "uid/avatar.webp",
      });
      expect(stripped).toEqual({ pseudonym_id: "rsp_123" });

      const redacted = sanitizeForAudit({
        action: "update",
        birth_date: "1998-05-15",
        avatar_path: "uid/avatar.webp",
      });
      expect(redacted).toEqual({
        action: "update",
        birth_date: "[REDACTED]",
        avatar_path: "[REDACTED]",
      });
    });
  });
});
