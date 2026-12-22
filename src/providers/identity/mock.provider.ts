import crypto from "node:crypto";
import type {
  IdentitySessionResult,
  IdentityStatusResult,
  IdentityVerificationProvider,
} from "./interface";

interface MockSessionRecord {
  sessionId: string;
  userId: string;
  createdAt: string;
}

export class MockIdentityProvider implements IdentityVerificationProvider {
  readonly providerName = "mock";
  readonly isMock = true;
  private readonly sessions = new Map<string, MockSessionRecord>();

  async createSession(input: {
    userId: string;
    callbackUrl: string;
    metadata?: Record<string, string>;
  }): Promise<IdentitySessionResult> {
    const sessionId = `mock-idv-${crypto.randomUUID()}`;
    this.sessions.set(sessionId, {
      sessionId,
      userId: input.userId,
      createdAt: new Date().toISOString(),
    });

    const redirect = new URL(input.callbackUrl);
    redirect.searchParams.set("sessionId", sessionId);
    redirect.searchParams.set("mock", "true");

    return {
      sessionId,
      redirectUrl: redirect.toString(),
      isMock: true,
    };
  }

  async getVerificationStatus(sessionId: string): Promise<IdentityStatusResult> {
    const record = this.sessions.get(sessionId);
    if (!record) {
      return {
        sessionId,
        status: "expired",
        level: "none",
        ageVerificationSource: "self_declared",
        isAgeVerifiedByKyc: false,
        isMock: true,
      };
    }

    return {
      sessionId,
      status: "pending",
      level: "mock_kyc",
      ageVerificationSource: "self_declared",
      isAgeVerifiedByKyc: false,
      isMock: true,
    };
  }

  async sendPhoneOtp(): Promise<{ challengeId: string; isMock: boolean }> {
    return {
      challengeId: `mock-otp-${crypto.randomUUID()}`,
      isMock: true,
    };
  }

  async verifyPhoneOtp(input: {
    challengeId: string;
    code: string;
  }): Promise<{ verified: boolean; isMock: boolean }> {
    return {
      verified: input.code === "000000",
      isMock: true,
    };
  }
}
