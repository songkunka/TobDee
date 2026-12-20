import { getProviderModes } from '@/lib/supabase/env';
import { getProviderEnv } from '@/lib/env';

export interface IdentityProviderStatus {
  provider: 'not_configured' | 'sandbox' | 'thaid';
  canVerifyRealMoneyTasks: boolean;
  canStartMock: boolean;
}

export interface ProviderSummary {
  identity: IdentityProviderStatus['provider'];
  payment: 'not_configured' | 'sandbox' | 'live';
  ai: 'not_configured' | 'sandbox' | 'live';
}

export function getIdentityProviderStatus(): IdentityProviderStatus {
  // The session registry only implements MockIdentityProvider in this snapshot.
  const modes = getProviderModes();
  const canStartMock = modes.identity === 'mock' && modes.ai === 'mock' &&
    modes.payment === 'sandbox' && modes.notification === 'mock' &&
    process.env.APP_ENV !== 'production' && process.env.NEXT_PUBLIC_APP_ENV !== 'production';
  return {
    provider: modes.identity === 'thaid' ? 'thaid' :
      process.env.IDENTITY_PROVIDER_MODE && ['sandbox', 'mock'].includes(modes.identity)
        ? 'sandbox' : 'not_configured',
    canStartMock,
    canVerifyRealMoneyTasks: false,
  };
}

export function getProviderSummary(): ProviderSummary {
  const env = getProviderEnv();
  return {
    identity: env.IDENTITY_PROVIDER_MODE,
    payment: env.PAYMENT_PROVIDER_MODE,
    ai: env.AI_PROVIDER_MODE,
  };
}
