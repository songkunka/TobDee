export interface Question {
  id: string;
  text: string;
  description: string;
  question_type: 'short_text' | 'long_text' | 'date' | 'number' | 'rating' | 'single_choice' | 'multiple_choice' | 'yes_no';
  is_required: boolean;
  randomize_options?: boolean;

  question_options: { id: string; label: string }[];
}

export interface Snapshot {
  responseId?: string;
  version: string;
  consent: string;
  consentVersion: string;
  questions: Question[];
}

export type Answers = Record<string, string | string[]>;

export function choices(q: Question) {
  if (q.question_type === 'yes_no') return [{ id: 'yes', label: 'ใช่' }, { id: 'no', label: 'ไม่ใช่' }];
  return ['single_choice', 'multiple_choice'].includes(q.question_type) ? q.question_options : [];
}

export function answerLabel(q: Question, value: Answers[string]) {
  if (!value || !value.length) return 'ข้ามข้อนี้';
  if (!choices(q).length) return String(value);
  return (Array.isArray(value) ? value : [value])
    .map(id => choices(q).find(o => o.id === id)?.label).join(', ');
}

export function invalidAnswer(q: Question, value: Answers[string] | undefined) {
  if (!value || !value.length || (typeof value === 'string' && !value.trim())) return q.is_required;
  const multiple = q.question_type === 'multiple_choice';
  if (multiple !== Array.isArray(value)) return true;
  if (multiple || ['single_choice', 'yes_no'].includes(q.question_type)) {
    const ids = Array.isArray(value) ? value : [value];
    return ids.some(id => !choices(q).some(o => o.id === id)) || new Set(ids).size !== ids.length;
  }
  if (typeof value !== 'string' || value.length > 5000) return true;
  if (q.question_type === 'number' || q.question_type === 'rating') return !/^-?[0-9]+([.][0-9]+)?$/.test(value);
  if (q.question_type === 'date') {
    const date = new Date(value);
    return !Number.isFinite(+date) || date.toISOString().slice(0, 10) !== value;
  }
  return false;
}


export type Attempt =
  | { state: 'draft'; revision: number; expires: string; snapshot: Snapshot; answers: Answers }
  | { state: 'ready'; version: string }
  | { state: 'closed' | 'blocked' | 'stale' | 'age' | 'identity' | 'full' | 'unsupported' | 'ineligible' |
      'submitted' | 'withdrawn' | 'expired' | 'error' };
