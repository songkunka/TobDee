import { getPublicAppEnv } from '@/lib/env';

export function EnvStatusBanner() {
  const appEnv = getPublicAppEnv();

  if (appEnv === 'production') {
    return null;
  }

  const label =
    appEnv === 'sandbox'
      ? 'DEMO / SANDBOX ENVIRONMENT — ใช้สำหรับทดสอบระบบเท่านั้น ไม่มีการทำธุรกรรมเงินจริง'
      : 'LOCAL ENVIRONMENT — โหมดพัฒนาในเครื่อง (Provider ภายนอกปิดอยู่ตามค่าเริ่มต้นเพื่อความปลอดภัย)';

  return (
    <div
      role="status"
      className="border-b border-[#f3dcc6] bg-[#fff4db] px-4 py-2 text-center text-xs font-semibold text-[#8a5600]"
    >
      <span className="inline-flex items-center gap-2">
        <span className="inline-block h-2 w-2 rounded-full bg-[#f37321]" aria-hidden="true" />
        {label}
      </span>
    </div>
  );
}
