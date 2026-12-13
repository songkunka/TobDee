export type PaymentMode = "sandbox" | "live";

export interface TopupIntentInput {
  projectId: string;
  amountSatang: number;
  currency: "THB";
  idempotencyKey: string;
  metadata?: Record<string, string>;
}

export interface TopupIntentResult {
  externalRef: string;
  idempotencyKey: string;
  amountSatang: number;
  currency: "THB";
  status: "pending" | "succeeded" | "failed";
  mode: PaymentMode;
  isMock: boolean;
}

export interface PayoutInput {
  withdrawalRequestId: string;
  amountSatang: number;
  currency: "THB";
  destinationRef: string;
  idempotencyKey: string;
}

export interface PayoutResult {
  externalRef: string;
  idempotencyKey: string;
  amountSatang: number;
  currency: "THB";
  status: "processing" | "completed" | "failed";
  mode: PaymentMode;
  isMock: boolean;
  failureReason?: string;
}

export interface PaymentProvider {
  readonly providerName: string;
  readonly mode: PaymentMode;
  readonly isMock: boolean;

  createTopupIntent(input: TopupIntentInput): Promise<TopupIntentResult>;
  getTopupStatus(externalRef: string): Promise<TopupIntentResult | null>;
  createPayout(input: PayoutInput): Promise<PayoutResult>;
  getPayoutStatus(externalRef: string): Promise<PayoutResult | null>;
}
