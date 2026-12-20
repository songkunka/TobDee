import { runtimePolicy } from '@/lib/env';

export function EnvStatusBanner() {
  const {appEnv,accountWrites,sandboxWrites} = runtimePolicy();

  if (appEnv === 'production' && accountWrites) {
    return null;
  }

  const label = !accountWrites
    ? 'ยังไม่เปิดให้บันทึกโปรไฟล์ สร้างโครงการ หรือส่งคำตอบในสภาพแวดล้อมนี้'
    : sandboxWrites
      ? 'Sandbox · ใช้เฉพาะข้อมูลทดสอบ ไม่มีการทำธุรกรรมเงินจริง'
      : 'ปิดการทดลองตอบและเผยแพร่แบบสอบถาม';

  return (
    <div
      role="status"
      className="border-b border-[#f3dcc6] bg-[#fff4db] px-4 py-2 text-center text-xs font-semibold text-[#8a5600]"
    >
      <span className="inline-flex items-center gap-2">
        <span className="inline-block h-2 w-2 rounded-full bg-[#f37321]" aria-hidden="true" />
        {appEnv.toUpperCase()} · {label}
      </span>
    </div>
  );
}
