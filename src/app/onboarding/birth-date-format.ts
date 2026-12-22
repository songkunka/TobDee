/**
 * Pure formatting and parsing helpers for Thai-standard DD/MM/YYYY (Gregorian ค.ศ.)
 * birth date inputs while storing canonical ISO YYYY-MM-DD values.
 */

export function isoToDisplayDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return '';
  return `${match[3]}/${match[2]}/${match[1]}`;
}

/**
 * Formats user typing into dd/mm/yyyy (up to 8 digits).
 * Also converts pasted ISO YYYY-MM-DD strings into dd/mm/yyyy.
 */
export function formatTypedDateInput(raw: string): string {
  const trimmed = raw.trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }

  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

export interface ParsedDisplayDate {
  complete: boolean;
  iso: string | null;
}

/**
 * Parses a dd/mm/yyyy string into a verified calendar ISO YYYY-MM-DD date.
 */
export function parseDisplayDateToIso(display: string): ParsedDisplayDate {
  const trimmed = display.trim();
  if (!trimmed) return { complete: false, iso: null };

  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
  if (!match) {
    const digits = trimmed.replace(/\D/g, '');
    return { complete: digits.length >= 8, iso: null };
  }

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1900) {
    return { complete: true, iso: null };
  }

  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return { complete: true, iso: null };
  }

  return {
    complete: true,
    iso: `${match[3]}-${match[2]}-${match[1]}`,
  };
}
