export const decline = { value: 'prefer_not_to_say', label: 'ไม่ประสงค์ระบุ' };

export function toggleAnswers(selected: readonly string[], value: string, limit: number) {
  if (selected.includes(value)) return selected.filter(item => item !== value);
  if (value === decline.value) return [value];
  const answers = selected.filter(item => item !== decline.value);
  return answers.length < limit ? [...answers, value] : [...selected];
}

export function provinceLabel(value: string) {
  return value === 'other' ? 'ข้อมูลเดิม (ไม่ได้เลือกจังหวัดเฉพาะ)' : value;
}

// Optional future API contract. Never derive a year from identity documents.
export function suggestedYear(source: unknown) {
  if (!source || typeof source !== 'object') return null;
  const data = source as Record<string, unknown>;
  const year = data.birthYear;
  return data.isMock === false && data.source === 'provider_kyc' && data.verified === true &&
    typeof year === 'number' && Number.isInteger(year) && year >= 1900 &&
    year <= new Date().getUTCFullYear() ? year : null;
}
