import { describe, expect, it } from 'vitest';
import {
  formatTypedDateInput,
  isoToDisplayDate,
  parseDisplayDateToIso,
} from '@/app/onboarding/birth-date-format';

describe('Thai DD/MM/YYYY birth date formatting & parsing', () => {
  it('converts ISO YYYY-MM-DD to dd/mm/yyyy', () => {
    expect(isoToDisplayDate('2000-03-25')).toBe('25/03/2000');
    expect(isoToDisplayDate('1995-12-01')).toBe('01/12/1995');
    expect(isoToDisplayDate('')).toBe('');
    expect(isoToDisplayDate(null)).toBe('');
    expect(isoToDisplayDate('invalid')).toBe('');
  });

  it('auto-formats typed digits into dd/mm/yyyy and converts pasted ISO dates', () => {
    expect(formatTypedDateInput('2')).toBe('2');
    expect(formatTypedDateInput('25')).toBe('25');
    expect(formatTypedDateInput('250')).toBe('25/0');
    expect(formatTypedDateInput('2503')).toBe('25/03');
    expect(formatTypedDateInput('25032000')).toBe('25/03/2000');
    expect(formatTypedDateInput('25/03/200099')).toBe('25/03/2000');
    expect(formatTypedDateInput('2000-03-25')).toBe('25/03/2000');
  });

  it('parses valid dd/mm/yyyy dates and rejects impossible calendar dates', () => {
    expect(parseDisplayDateToIso('25/03/2000')).toEqual({
      complete: true,
      iso: '2000-03-25',
    });
    expect(parseDisplayDateToIso('29/02/2000')).toEqual({
      complete: true,
      iso: '2000-02-29',
    });
    // Non-leap year Feb 29
    expect(parseDisplayDateToIso('29/02/2001')).toEqual({
      complete: true,
      iso: null,
    });
    // Impossible month/day
    expect(parseDisplayDateToIso('31/04/2000')).toEqual({
      complete: true,
      iso: null,
    });
    expect(parseDisplayDateToIso('15/13/2000')).toEqual({
      complete: true,
      iso: null,
    });
    // Incomplete typing
    expect(parseDisplayDateToIso('25/03/20')).toEqual({
      complete: false,
      iso: null,
    });
    expect(parseDisplayDateToIso('')).toEqual({
      complete: false,
      iso: null,
    });
  });
});
