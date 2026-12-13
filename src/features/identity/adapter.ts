import { getProviderEnv } from '@/lib/env';

export interface IdentityProviderStatus {
  provider: 'not_configured' | 'sandbox' | 'thaid';
  canVerifyRealMoneyTasks: boolean;
  labelTh: string;
  descriptionTh: string;
}

export interface ProviderSummary {
  identity: IdentityProviderStatus['provider'];
  payment: 'not_configured' | 'sandbox' | 'live';
  ai: 'not_configured' | 'sandbox' | 'live';
}

export function getIdentityProviderStatus(): IdentityProviderStatus {
  const env = getProviderEnv();

  if (env.IDENTITY_PROVIDER_MODE === 'not_configured') {
    return {
      provider: 'not_configured',
      canVerifyRealMoneyTasks: false,
      labelTh: 'ยังไม่เชื่อมต่อระบบยืนยันตัวตน (Not Configured)',
      descriptionTh:
        'ระบบยังไม่เชื่อมต่อ ThaID หรือ e-KYC จริง จึงยังไม่เปิดรับงานที่มีค่าตอบแทนเป็นเงินจริง และไม่ขอเก็บเลขบัตรประชาชนดิบในขั้นตอนนี้',
    };
  }

  if (env.IDENTITY_PROVIDER_MODE === 'sandbox') {
    return {
      provider: 'sandbox',
      canVerifyRealMoneyTasks: false,
      labelTh: 'โหมดทดสอบ (Sandbox — ไม่ใช่การยืนยันตัวตนจริง)',
      descriptionTh:
        'ใช้สำหรับทดสอบการทำงานของ Workflow เท่านั้น สถานะในโหมด Sandbox ไม่สามารถนำไปใช้รับหรือถอนเงินจริงได้',
    };
  }

  return {
    provider: 'thaid',
    canVerifyRealMoneyTasks: true,
    labelTh: 'เชื่อมต่อ ThaID แล้ว',
    descriptionTh: 'พร้อมตรวจสอบตัวตนผ่านผู้ให้บริการที่ได้รับอนุญาต',
  };
}

export function getProviderSummary(): ProviderSummary {
  const env = getProviderEnv();
  return {
    identity: env.IDENTITY_PROVIDER_MODE,
    payment: env.PAYMENT_PROVIDER_MODE,
    ai: env.AI_PROVIDER_MODE,
  };
}
