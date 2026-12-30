import { getProviderModes, runtimePolicy } from '@/lib/env';
import { evaluateIdentityVerificationReadiness } from '@/modules/identity/readiness';

export function getIdentityProviderStatus() {
  const policy = runtimePolicy();
  const readiness = evaluateIdentityVerificationReadiness();
  return {
    provider: readiness.enabled ? readiness.mode : policy.providers.identity,
    providerLabel: readiness.providerLabel,
    flowType: readiness.flowType,
    canStartMock: false,
    canVerifyRealMoneyTasks: readiness.enabled,
    readiness,
  };
}

export const getProviderSummary = getProviderModes;
