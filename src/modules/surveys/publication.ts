import { z } from 'zod';
import { criteriaSchema } from './targeting';
import { targetingUpdateSchema } from './schemas';

export { criteriaSchema };

export const settingsSchema = targetingUpdateSchema.extend({
  versionId: z.string().uuid(),
  updatedAt: z.string().datetime({ offset: true }),
  rewardSatang: z.number().int().min(0).max(500000),
  criteria_json: criteriaSchema,
}).refine(v => v.quotas.length === 1 && !Object.keys(v.quotas[0].criteria_json).length);

export const documentNames: Record<string, string> = {
  approval_or_exemption_letter: 'หนังสืออนุมัติหรือยกเว้นจริยธรรม',
  participant_info_sheet: 'เอกสารชี้แจงผู้เข้าร่วม',
  consent_form: 'แบบขอความยินยอม',
};

export interface Publication {
  versionId: string;
  updatedAt: string;
  versionNumber: number;
  projectStatus: string;
  locked: boolean;
  sandbox: boolean;
  questionCount: number;
  minutes: number;
  reward: number;
  fee: number;
  bps: number;
  target: number;
  criteria: z.infer<typeof criteriaSchema>;
  quotaLabel: string;
  supported: boolean;
  versionPublished: boolean;
  completed: number;
  reserved: number;
  available: number;
  required: number;
  blockers: string[];
  documents: { type: string; status: string }[];
  ethicsRequired: boolean;
  screened: boolean;
  settingsFrozen: boolean;
  canSubmit: boolean;
  storageReady: boolean;
  serviceFeeChargingEnabled?: boolean;
}

export function satangFromInput(value: string) {
  if (!/^[0-9]+(?:[.][0-9]{1,2})?$/.test(value)) return null;
  const [baht, fraction = ''] = value.split('.');
  const satang = Number(baht) * 100 + Number(fraction.padEnd(2,'0'));
  return Number.isSafeInteger(satang) && satang <= 500000 ? satang : null;
}
