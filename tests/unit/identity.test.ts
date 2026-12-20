import { afterEach, describe, expect, it } from 'vitest';
import { getIdentityProviderStatus } from '@/features/identity/adapter';

describe('Identity Provider Adapter', () => {
  const origEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...origEnv };
  });

  it('defaults to not_configured and disables real-money tasks', () => {
    delete process.env.IDENTITY_PROVIDER_MODE;
    process.env.APP_ENV = 'local';
    const status = getIdentityProviderStatus();
    expect(status.provider).toBe('not_configured');
    expect(status.canVerifyRealMoneyTasks).toBe(false);
  });

  it('keeps real-money tasks disabled in sandbox mode', () => {
    process.env.APP_ENV = 'sandbox';
    process.env.IDENTITY_PROVIDER_MODE = 'sandbox';
    const status = getIdentityProviderStatus();
    expect(status.provider).toBe('not_configured');
    expect(status.canVerifyRealMoneyTasks).toBe(false);
  });

  it('does not treat a configured ThaID name as a live adapter', () => {
    process.env.APP_ENV = 'production';
    process.env.IDENTITY_PROVIDER_MODE = 'thaid';
    process.env.PAYMENT_PROVIDER_MODE = 'live';
    process.env.AI_PROVIDER_MODE = 'live';
    const status = getIdentityProviderStatus();
    expect(status.provider).toBe('not_configured');
    expect(status.canVerifyRealMoneyTasks).toBe(false);
    expect(status.canStartMock).toBe(false);
  });
});
