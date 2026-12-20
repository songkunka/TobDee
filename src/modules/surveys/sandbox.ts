import { runtimePolicy } from '@/lib/env';

export function responseSandboxEnabled() {
  return runtimePolicy().sandboxWrites;
}

export const publicationSandbox = responseSandboxEnabled;
