import { runtimePolicy } from '@/lib/env';
import type { AIProvider } from "./ai/interface";
import { MockAIProvider } from "./ai/mock.provider";
import type { IdentityVerificationProvider } from "./identity/interface";
import { MockIdentityProvider } from "./identity/mock.provider";
import type { NotificationProvider } from "./notification/interface";
import { MockNotificationProvider } from "./notification/mock.provider";
import type { PaymentProvider } from "./payment/interface";
import { MockPaymentProvider } from "./payment/mock.provider";
import type { FileStorageProvider } from "./storage/interface";
import { SupabaseStorageProvider } from "./storage/supabase.provider";

export interface ProviderRegistry {
  ai: AIProvider;
  identity: IdentityVerificationProvider;
  payment: PaymentProvider;
  storage: FileStorageProvider;
  notification: NotificationProvider;
}

export function createProviders(): ProviderRegistry {
  if (!runtimePolicy().sandboxWrites) throw new Error('Sandbox providers disabled');
  return {
    ai: new MockAIProvider(),
    identity: new MockIdentityProvider(),
    payment: new MockPaymentProvider(),
    notification: new MockNotificationProvider(),
    storage: new SupabaseStorageProvider(),
  };
}
