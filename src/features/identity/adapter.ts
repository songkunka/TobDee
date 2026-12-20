import { getProviderModes, runtimePolicy } from '@/lib/env';

export function getIdentityProviderStatus() {
  const policy = runtimePolicy();
  return {
    provider: policy.providers.identity,
    canStartMock: policy.sandboxWrites,
    canVerifyRealMoneyTasks: false,
  };
}

export const getProviderSummary = getProviderModes;
