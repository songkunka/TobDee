import { describe, expect, it } from "vitest";
import {
  isMatchingEthicsExtension,
  matchesDocumentMagicBytes,
  shouldUseSecureCookies,
  validateApiMutationCsrf,
} from "@/lib/security/hardening";

describe("P1 security hardening helpers", () => {
  describe("CSRF guard (validateApiMutationCsrf)", () => {
    it("allows safe read methods and Bearer-authenticated mutations", () => {
      expect(
        validateApiMutationCsrf({
          method: "GET",
          pathname: "/api/v1/wallet",
          origin: "https://evil.example",
          secFetchSite: "cross-site",
          requestOrigin: "https://tobdee.com",
        }),
      ).toEqual({ ok: true });

      expect(
        validateApiMutationCsrf({
          method: "POST",
          pathname: "/api/v1/withdrawals",
          authorization: "Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig",
          origin: "https://other.example",
          secFetchSite: "cross-site",
          contentType: "application/json",
          requestOrigin: "https://tobdee.com",
        }),
      ).toEqual({ ok: true });
    });

    it("blocks cross-site Sec-Fetch-Site, same-site subdomain Origin mismatch, and text/plain simple requests", () => {
      expect(
        validateApiMutationCsrf({
          method: "POST",
          pathname: "/api/v1/admin/responses/123/decision",
          origin: "https://tobdee.com",
          secFetchSite: "cross-site",
          contentType: "application/json",
          requestOrigin: "https://tobdee.com",
        }),
      ).toEqual({ ok: false, reason: "csrf_cross_site_blocked" });

      // Sibling subdomain CSRF attempt (SameSite=Lax cookie still sent!)
      expect(
        validateApiMutationCsrf({
          method: "POST",
          pathname: "/api/v1/admin/projects/123/decision",
          origin: "https://staging.tobdee.com",
          secFetchSite: "same-site",
          contentType: "application/json",
          requestOrigin: "https://tobdee.com",
          configuredSiteUrl: "https://tobdee.com",
        }),
      ).toEqual({ ok: false, reason: "csrf_origin_mismatch" });

      // text/plain JSON body simple-request CSRF
      expect(
        validateApiMutationCsrf({
          method: "POST",
          pathname: "/api/v1/my-surveys/123/publish",
          origin: "https://tobdee.com",
          secFetchSite: "same-origin",
          contentType: "text/plain;charset=UTF-8",
          requestOrigin: "https://tobdee.com",
        }),
      ).toEqual({ ok: false, reason: "csrf_unsupported_content_type" });
    });

    it("allows multipart/form-data strictly on POST /api/v1/profile/avatar and same-origin JSON/DELETE", () => {
      expect(
        validateApiMutationCsrf({
          method: "POST",
          pathname: "/api/v1/profile/avatar",
          origin: "https://tobdee.com",
          secFetchSite: "same-origin",
          contentType: "multipart/form-data; boundary=---123",
          requestOrigin: "https://tobdee.com",
        }),
      ).toEqual({ ok: true });

      expect(
        validateApiMutationCsrf({
          method: "POST",
          pathname: "/api/v1/withdrawals",
          origin: "https://tobdee.com",
          secFetchSite: "same-origin",
          contentType: "multipart/form-data; boundary=---123",
          requestOrigin: "https://tobdee.com",
        }),
      ).toEqual({ ok: false, reason: "csrf_unsupported_content_type" });

      expect(
        validateApiMutationCsrf({
          method: "DELETE",
          pathname: "/api/v1/profile/avatar",
          origin: "https://tobdee.com",
          secFetchSite: "same-origin",
          contentType: null,
          requestOrigin: "https://tobdee.com",
        }),
      ).toEqual({ ok: true });
    });
  });

  describe("Ethics document magic-byte & extension validation", () => {
    it("matches MIME types to extensions strictly", () => {
      expect(isMatchingEthicsExtension("application/pdf", "pdf")).toBe(true);
      expect(isMatchingEthicsExtension("image/png", "png")).toBe(true);
      expect(isMatchingEthicsExtension("image/jpeg", "jpg")).toBe(true);
      expect(isMatchingEthicsExtension("image/jpeg", "jpeg")).toBe(true);
      expect(isMatchingEthicsExtension("image/png", "pdf")).toBe(false);
      expect(isMatchingEthicsExtension("application/pdf", "png")).toBe(false);
    });

    it("validates PDF, PNG, and JPEG magic bytes and rejects spoofed HTML/SVG", () => {
      const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);
      const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      const jpgBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
      const htmlSpoof = new TextEncoder().encode("<html><script>alert(1)</script></html>");

      expect(matchesDocumentMagicBytes(pdfBytes, "application/pdf")).toBe(true);
      expect(matchesDocumentMagicBytes(pngBytes, "image/png")).toBe(true);
      expect(matchesDocumentMagicBytes(jpgBytes, "image/jpeg")).toBe(true);

      expect(matchesDocumentMagicBytes(htmlSpoof, "application/pdf")).toBe(false);
      expect(matchesDocumentMagicBytes(htmlSpoof, "image/png")).toBe(false);
      expect(matchesDocumentMagicBytes(pngBytes, "application/pdf")).toBe(false);
    });
  });

  describe("Secure cookie policy (shouldUseSecureCookies)", () => {
    it("enforces Secure on HTTPS deployments and production, allows local HTTP loopback", () => {
      expect(
        shouldUseSecureCookies({
          NEXT_PUBLIC_SITE_URL: "https://tobdee.com",
          APP_ENV: "production",
        }),
      ).toBe(true);

      expect(
        shouldUseSecureCookies({
          NEXT_PUBLIC_SITE_URL: "https://staging.tobdee.com",
          APP_ENV: "staging",
        }),
      ).toBe(true);

      expect(
        shouldUseSecureCookies({
          NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
          APP_ENV: "staging",
        }),
      ).toBe(false);

      expect(
        shouldUseSecureCookies({
          NEXT_PUBLIC_SITE_URL: "http://127.0.0.1:3000",
          APP_ENV: "development",
        }),
      ).toBe(false);
    });
  });
});
