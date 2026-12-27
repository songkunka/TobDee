import { describe, expect, it } from 'vitest';
import {
  computeWizardStepTones,
  getNextWizardStep,
  getPrevWizardStep,
  resolveWizardStepFromLocation,
  WIZARD_STEPS,
} from '@/components/surveys/settings-wizard';
import type { Publication } from '@/modules/surveys/publication';

const basePublication: Publication = {
  sandbox: true,
  storageReady: true,
  projectStatus: 'DRAFT',
  versionId: 'v1',
  versionNumber: 1,
  versionPublished: false,
  updatedAt: '2026-12-27T00:00:00.000Z',
  locked: false,
  settingsFrozen: false,
  supported: true,
  questionCount: 10,
  minutes: 5,
  target: 100,
  completed: 0,
  quotaLabel: 'ทั่วไป',
  reward: 200,
  fee: 70,
  bps: 3500,
  required: 27000,
  available: 30000,
  reserved: 0,
  criteria: {},
  screened: true,
  ethicsRequired: false,
  documents: [],
  canSubmit: false,
  blockers: [],
};

describe('Settings 5-step wizard helper', () => {
  it('defines the 5 sequential steps in order', () => {
    expect(WIZARD_STEPS.map((s) => s.id)).toEqual([
      'metadata',
      'target',
      'budget',
      'ethics',
      'summary',
    ]);
    expect(getNextWizardStep('metadata')).toBe('target');
    expect(getNextWizardStep('summary')).toBeNull();
    expect(getPrevWizardStep('metadata')).toBeNull();
    expect(getPrevWizardStep('summary')).toBe('ethics');
  });

  it('resolves deep links from hash, query params, and published status', () => {
    expect(resolveWizardStepFromLocation({ hash: '#budget' })).toBe('budget');
    expect(resolveWizardStepFromLocation({ hash: '#approval' })).toBe('ethics');
    expect(resolveWizardStepFromLocation({ search: '?step=summary' })).toBe('summary');
    expect(
      resolveWizardStepFromLocation({ projectStatus: 'PUBLISHED' }),
    ).toBe('summary');
    expect(resolveWizardStepFromLocation({ projectStatus: 'DRAFT' })).toBe(
      'metadata',
    );
  });

  it('computes accurate step tones from blockers and review states', () => {
    const readyTones = computeWizardStepTones({
      title: 'แบบสอบถาม AI',
      objective: 'ศึกษาพฤติกรรมการใช้งาน',
      publication: basePublication,
    });
    expect(readyTones).toEqual({
      metadata: 'done',
      target: 'done',
      budget: 'done',
      ethics: 'done',
      summary: 'done',
    });

    const missingBudgetAndReview = computeWizardStepTones({
      title: 'แบบสอบถาม AI',
      objective: 'ศึกษาพฤติกรรมการใช้งาน',
      publication: {
        ...basePublication,
        projectStatus: 'ADMIN_REVIEW',
        available: 0,
        blockers: ['INSUFFICIENT_PROJECT_FUNDING', 'ADMIN_REVIEW_REQUIRED'],
      },
    });
    expect(missingBudgetAndReview.budget).toBe('attention');
    expect(missingBudgetAndReview.ethics).toBe('pending');
  });
});
