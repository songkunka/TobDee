import crypto from "node:crypto";
import type {
  PaymentProvider,
  PayoutInput,
  PayoutResult,
  TopupIntentInput,
  TopupIntentResult,
} from "./interface";

function assertSatangAmount(amountSatang: number) {
  if (!Number.isInteger(amountSatang) || amountSatang <= 0) {
    throw new Error("amountSatang must be a positive integer");
  }
}

export class MockPaymentProvider implements PaymentProvider {
  readonly providerName = "mock_sandbox";
  readonly mode = "sandbox" as const;
  readonly isMock = true;

  private readonly topupsByKey = new Map<string, TopupIntentResult>();
  private readonly topupsByRef = new Map<string, TopupIntentResult>();
  private readonly payoutsByKey = new Map<string, PayoutResult>();
  private readonly payoutsByRef = new Map<string, PayoutResult>();

  async createTopupIntent(input: TopupIntentInput): Promise<TopupIntentResult> {
    assertSatangAmount(input.amountSatang);
    if (!input.idempotencyKey.trim()) {
      throw new Error("idempotencyKey is required");
    }

    const existing = this.topupsByKey.get(input.idempotencyKey);
    if (existing) {
      return existing;
    }

    const result: TopupIntentResult = {
      externalRef: `sbx-topup-${crypto.randomUUID()}`,
      idempotencyKey: input.idempotencyKey,
      amountSatang: input.amountSatang,
      currency: "THB",
      status: "succeeded",
      mode: "sandbox",
      isMock: true,
    };

    this.topupsByKey.set(input.idempotencyKey, result);
    this.topupsByRef.set(result.externalRef, result);
    return result;
  }

  async getTopupStatus(externalRef: string): Promise<TopupIntentResult | null> {
    return this.topupsByRef.get(externalRef) ?? null;
  }

  async createPayout(input: PayoutInput): Promise<PayoutResult> {
    assertSatangAmount(input.amountSatang);
    if (!input.idempotencyKey.trim()) {
      throw new Error("idempotencyKey is required");
    }

    const existing = this.payoutsByKey.get(input.idempotencyKey);
    if (existing) {
      return existing;
    }

    const result: PayoutResult = {
      externalRef: `sbx-payout-${crypto.randomUUID()}`,
      idempotencyKey: input.idempotencyKey,
      amountSatang: input.amountSatang,
      currency: "THB",
      status: "completed",
      mode: "sandbox",
      isMock: true,
    };

    this.payoutsByKey.set(input.idempotencyKey, result);
    this.payoutsByRef.set(result.externalRef, result);
    return result;
  }

  async getPayoutStatus(externalRef: string): Promise<PayoutResult | null> {
    return this.payoutsByRef.get(externalRef) ?? null;
  }
}
