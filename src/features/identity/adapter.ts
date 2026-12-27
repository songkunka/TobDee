import { getProviderModes, runtimePolicy } from '@/lib/env';
import { evaluateIdentityVerificationReadiness } from '@/modules/identity/readiness';

export function getIdentityProviderStatus() {
  const policy = runtimePolicy();
  const readiness = evaluateIdentityVerificationReadiness();
  return {
    provider: readiness.enabled ? readiness.mode : policy.providers.identity,
    canStartMock: false,
    canVerifyRealMoneyTasks: readiness.enabled,
    readiness,
  };
}

export const getProviderSummary = getProviderModes;
