import { getProviderModes, getSupabasePublicEnv } from "@/lib/supabase/env";
import type { AIProvider } from "./ai/interface";
import { MockAIProvider } from "./ai/mock.provider";
import type { IdentityVerificationProvider } from "./identity/interface";
import { MockIdentityProvider } from "./identity/mock.provider";
import type { NotificationProvider } from "./notification/interface";
import { MockNotificationProvider } from "./notification/mock.provider";
import type { PaymentProvider } from "./payment/interface";
import { MockPaymentProvider } from "./payment/mock.provider";
import type { FileStorageProvider } from "./storage/interface";
import { MockStorageProvider } from "./storage/mock.provider";
import { SupabaseStorageProvider } from "./storage/supabase.provider";

export interface ProviderRegistry {
  ai: AIProvider;
  identity: IdentityVerificationProvider;
  payment: PaymentProvider;
  storage: FileStorageProvider;
  notification: NotificationProvider;
}

/**
 * Resolves active providers from environment configuration.
 * Defaults safely to mock/sandbox implementations for MVP so paid APIs are never called accidentally.
 */
export function createProviders(): ProviderRegistry {
  const modes = getProviderModes();
  const hasSupabase = getSupabasePublicEnv() !== null;

  const ai: AIProvider = new MockAIProvider();
  const identity: IdentityVerificationProvider = new MockIdentityProvider();
  const payment: PaymentProvider = new MockPaymentProvider();
  const notification: NotificationProvider = new MockNotificationProvider();
  const storage: FileStorageProvider = hasSupabase
    ? new SupabaseStorageProvider()
    : new MockStorageProvider();

  if (
    modes.ai !== "mock" ||
    modes.identity !== "mock" ||
    modes.payment !== "sandbox" ||
    modes.notification !== "mock"
  ) {
    // Live vendor adapters are intentionally not enabled yet in MVP.
    // Fail loudly rather than pretending a live integration is active.
    throw new Error(
      "Non-mock provider mode requested, but only mock/sandbox adapters are configured in MVP.",
    );
  }

  return { ai, identity, payment, storage, notification };
}
