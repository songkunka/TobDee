import type { Publication } from '@/modules/surveys/publication';

export type WizardStepId =
  | 'metadata'
  | 'target'
  | 'budget'
  | 'ethics'
  | 'summary';

export type WizardStepTone = 'done' | 'attention' | 'pending' | 'neutral';

export interface WizardStepMeta {
  id: WizardStepId;
  order: number;
  label: string;
  shortLabel: string;
}

export const WIZARD_STEPS: readonly WizardStepMeta[] = [
  { id: 'metadata', order: 1, label: 'ข้อมูลโครงการ', shortLabel: 'ข้อมูล' },
  { id: 'target', order: 2, label: 'กลุ่มเป้าหมาย', shortLabel: 'เป้าหมาย' },
  { id: 'budget', order: 3, label: 'โควตาและงบประมาณ', shortLabel: 'งบประมาณ' },
  { id: 'ethics', order: 4, label: 'จริยธรรมและตรวจ', shortLabel: 'ตรวจสอบ' },
  { id: 'summary', order: 5, label: 'สรุปและเผยแพร่', shortLabel: 'สรุป' },
];

const HASH_TO_STEP: Record<string, WizardStepId> = {
  metadata: 'metadata',
  target: 'target',
  budget: 'budget',
  ethics: 'ethics',
  approval: 'ethics',
  summary: 'summary',
};

export function resolveWizardStepFromLocation(input: {
  hash?: string;
  search?: string;
  projectStatus?: string;
}): WizardStepId {
  const cleanHash = (input.hash ?? '').replace(/^#/, '').trim().toLowerCase();
  if (cleanHash && HASH_TO_STEP[cleanHash]) {
    return HASH_TO_STEP[cleanHash];
  }

  if (input.search) {
    const params = new URLSearchParams(input.search);
    const stepParam = (params.get('step') ?? '').trim().toLowerCase();
    if (stepParam && HASH_TO_STEP[stepParam]) {
      return HASH_TO_STEP[stepParam];
    }
  }

  if (
    input.projectStatus === 'PUBLISHED' ||
    input.projectStatus === 'PAUSED' ||
    input.projectStatus === 'CLOSED' ||
    input.projectStatus === 'COMPLETED'
  ) {
    return 'summary';
  }

  return 'metadata';
}

export function getNextWizardStep(current: WizardStepId): WizardStepId | null {
  const index = WIZARD_STEPS.findIndex((s) => s.id === current);
  if (index < 0 || index >= WIZARD_STEPS.length - 1) return null;
  return WIZARD_STEPS[index + 1].id;
}

export function getPrevWizardStep(current: WizardStepId): WizardStepId | null {
  const index = WIZARD_STEPS.findIndex((s) => s.id === current);
  if (index <= 0) return null;
  return WIZARD_STEPS[index - 1].id;
}

export function computeWizardStepTones(input: {
  title: string;
  objective: string;
  publication?: Publication;
}): Record<WizardStepId, WizardStepTone> {
  const d = input.publication;
  const hasMetadata =
    input.title.trim().length >= 3 && input.objective.trim().length >= 5;

  if (!d) {
    return {
      metadata: hasMetadata ? 'done' : 'attention',
      target: 'neutral',
      budget: 'neutral',
      ethics: 'neutral',
      summary: 'neutral',
    };
  }

  const hasBlocker = (code: string) => d.blockers.includes(code);
  const categoryBlocked = hasBlocker('CATEGORY_BLOCKED_IN_MVP');
  const metadataTone: WizardStepTone =
    !hasMetadata || categoryBlocked ? 'attention' : 'done';

  const targetTone: WizardStepTone = hasBlocker('UNSUPPORTED')
    ? 'attention'
    : d.target > 0
      ? 'done'
      : 'neutral';

  const budgetTone: WizardStepTone =
    hasBlocker('MISSING_QUOTA') ||
    hasBlocker('INSUFFICIENT_PROJECT_FUNDING') ||
    d.target <= 0
      ? 'attention'
      : 'done';

  const hasEthicsBlocker = d.blockers.some(
    (b) =>
      b === 'MISSING_AI_ETHICS_SCREENING' ||
      b.startsWith('ETHICS_') ||
      b === 'DOCUMENTS',
  );
  const inReview =
    d.projectStatus === 'ADMIN_REVIEW' ||
    d.projectStatus === 'DOCUMENT_REVIEW';
  const adminMissing = hasBlocker('ADMIN_REVIEW_REQUIRED') && !inReview;
  const ethicsTone: WizardStepTone =
    hasEthicsBlocker || adminMissing
      ? 'attention'
      : inReview
        ? 'pending'
        : 'done';

  const summaryTone: WizardStepTone = d.versionPublished
    ? 'done'
    : d.blockers.length === 0
      ? 'done'
      : inReview && d.blockers.every((b) => b === 'ADMIN_REVIEW_REQUIRED' || b === 'IN_REVIEW')
        ? 'pending'
        : 'neutral';

  return {
    metadata: metadataTone,
    target: targetTone,
    budget: budgetTone,
    ethics: ethicsTone,
    summary: summaryTone,
  };
}
