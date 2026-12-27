export const noticeVersion = 'v1.2';
export const noticeUpdatedDateTh = '27 ธันวาคม 2569';

export interface LegalOperatorInfo {
  serviceName: string;
  operatorName: string | null;
  siteHost: string;
  supportEmail: string | null;
  supportContactUrl: string | null;
}

function clean(raw: string | undefined): string | null {
  const trimmed = raw?.trim();
  return trimmed ? trimmed : null;
}

function safeHttpsUrl(raw: string | undefined): string | null {
  const value = clean(raw);
  if (!value) return null;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

/**
 * Reads confirmed operator identity & out-of-account support channels from public env vars.
 * Never fabricates unconfirmed legal entity names, emails, or URLs.
 */
export function getLegalOperatorInfo(
  source: Readonly<Record<string, string | undefined>> = process.env,
): LegalOperatorInfo {
  const siteUrl = clean(source.NEXT_PUBLIC_SITE_URL);
  let siteHost = 'tobdee.netlify.app';
  if (siteUrl) {
    try {
      siteHost = new URL(siteUrl).host;
    } catch {
      /* keep default host */
    }
  }

  return {
    serviceName: 'ตอบดี (TobDee)',
    operatorName: clean(source.NEXT_PUBLIC_OPERATOR_NAME),
    siteHost,
    supportEmail: clean(source.NEXT_PUBLIC_SUPPORT_EMAIL),
    supportContactUrl: safeHttpsUrl(source.NEXT_PUBLIC_SUPPORT_CONTACT_URL),
  };
}
