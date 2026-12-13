export type VerificationLevel =
  | "none"
  | "contact_verified"
  | "mock_kyc"
  | "provider_kyc";

export type VerificationSessionStatus =
  | "pending"
  | "verified"
  | "rejected"
  | "expired";

export interface IdentitySessionResult {
  sessionId: string;
  redirectUrl?: string;
  isMock: boolean;
}

export interface IdentityStatusResult {
  sessionId: string;
  status: VerificationSessionStatus;
  level: VerificationLevel;
  /**
   * Architecture v2 rule 6.2:
   * During mock phase, age must NEVER be reported as verified by e-KYC.
   */
  ageVerificationSource: "self_declared" | "provider_kyc";
  isAgeVerifiedByKyc: boolean;
  duplicateSignalHash?: string;
  verifiedAt?: string;
  isMock: boolean;
}

export interface IdentityVerificationProvider {
  readonly providerName: string; // 'mock' | 'thaid' | 'ndid' | ...
  readonly isMock: boolean;

  createSession(input: {
    userId: string;
    callbackUrl: string;
    metadata?: Record<string, string>;
  }): Promise<IdentitySessionResult>;

  getVerificationStatus(sessionId: string): Promise<IdentityStatusResult>;

  /**
   * Future-ready hooks for Phone OTP (separate from legal identity verification).
   */
  sendPhoneOtp?(input: {
    userId: string;
    phoneE164: string;
  }): Promise<{ challengeId: string; isMock: boolean }>;

  verifyPhoneOtp?(input: {
    challengeId: string;
    code: string;
  }): Promise<{ verified: boolean; isMock: boolean }>;
}
