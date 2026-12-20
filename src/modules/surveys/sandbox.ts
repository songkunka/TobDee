// No response writes unless the server explicitly runs the isolated sandbox.
export function responseSandboxEnabled() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url || !/^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::[0-9]+)?\/?$/.test(url)) return false;
  return process.env.APP_ENV === 'sandbox' && process.env.NEXT_PUBLIC_APP_ENV !== 'production'
    && (process.env.IDENTITY_PROVIDER_MODE ?? 'mock') === 'mock';
}

export function publicationSandbox() {
  return responseSandboxEnabled() && (process.env.PAYMENT_PROVIDER_MODE ?? 'sandbox') === 'sandbox'
    && (process.env.AI_PROVIDER_MODE ?? 'mock') === 'mock'
    && (process.env.NOTIFICATION_PROVIDER_MODE ?? 'mock') === 'mock';
}
