import type { PkceChallenge } from "./data-minimization";

export interface ThaiDRpConfig {
  clientId: string;
  issuerUrl: string;
  redirectUri: string;
  scopes: string;
}

export function readThaiDRpConfig(
  source: Readonly<Record<string, string | undefined>> = process.env,
): ThaiDRpConfig | null {
  const clientId = source.THAID_CLIENT_ID?.trim();
  const issuerUrl = source.THAID_ISSUER_URL?.trim();
  const redirectUri = source.THAID_REDIRECT_URI?.trim();
  const scopes = source.THAID_SCOPES?.trim();
  if (!clientId || !issuerUrl || !redirectUri || !scopes) return null;
  return { clientId, issuerUrl, redirectUri, scopes };
}

/**
 * Builds the ThaID OIDC Authorization Code + PKCE (S256) URL with minimal approved scopes.
 */
export function buildThaiDAuthorizationUrl(
  config: ThaiDRpConfig,
  pkce: PkceChallenge,
): string {
  const base = config.issuerUrl.replace(/\/+$/, "");
  const authUrl = new URL(`${base}/api/v2/oauth2/auth/`);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("client_id", config.clientId);
  authUrl.searchParams.set("redirect_uri", config.redirectUri);
  authUrl.searchParams.set("scope", config.scopes);
  authUrl.searchParams.set("state", pkce.state);
  authUrl.searchParams.set("nonce", pkce.nonce);
  authUrl.searchParams.set("code_challenge", pkce.codeChallenge);
  authUrl.searchParams.set("code_challenge_method", pkce.codeChallengeMethod);
  return authUrl.toString();
}

export function parseThaiDCallbackParams(url: URL):
  | { ok: true; code: string; state: string }
  | { ok: false; errorCode: string } {
  const providerError = url.searchParams.get("error")?.trim();
  if (providerError) {
    return { ok: false, errorCode: providerError };
  }
  const code = url.searchParams.get("code")?.trim();
  const state = url.searchParams.get("state")?.trim();
  if (!code || !state) {
    return { ok: false, errorCode: "missing_code_or_state" };
  }
  return { ok: true, code, state };
}
