import Image from 'next/image';
import Link from 'next/link';
import collectProject from '../collect-project.svg';
import { ArrowRightIcon } from './Icons';

const steps = [
  {
    title: 'ตั้งชื่อและกลุ่มเป้าหมาย',
    detail: 'เลือกหมวดหมู่และคุณสมบัติผู้ตอบที่ต้องการ',
    icon: (
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="9" />
        <circle cx="12" cy="12" r="4.5" />
        <circle cx="12" cy="12" r="1.2" fill="currentColor" />
      </svg>
    ),
  },
  {
    title: 'สร้างคำถามได้ทันที',
    detail: 'รองรับทั้งตัวเลือกและปลายเปิดในหน้าเดียว',
    icon: (
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <rect x="4" y="3.5" width="16" height="17" rx="3" />
        <path d="M8.5 9h7M8.5 13h7M8.5 17h4.5" />
      </svg>
    ),
  },
  {
    title: 'เผยแพร่และรับผลลัพธ์',
    detail: 'ติดตามจำนวนผู้ตอบและสรุปข้อมูลครบตามโควตา',
    icon: (
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 19h16M7 16v-4M12 16V9M17 16V5" />
      </svg>
    ),
  },
];

export function AppBand() {
  return (
    <section className="tb-collect" id="collect" aria-labelledby="collect-title">
      <div className="tb-container tb-collect-grid">
        <div className="tb-collect-copy">
          <h2 id="collect-title">เริ่มเก็บข้อมูลด้วยการสร้างโครงการ</h2>
          <p className="tb-collect-lead">
            สำหรับเจ้าของร้าน ทีมพัฒนาสินค้า และนักศึกษา ใช้บัญชีเดิมได้ทันที
          </p>
          <ul className="tb-collect-steps">
            {steps.map(({ title, detail, icon }) => (
              <li key={title}>
                <span className="tb-collect-icon" aria-hidden="true">{icon}</span>
                <div>
                  <strong>{title}</strong>
                  <span>{detail}</span>
                </div>
              </li>
            ))}
          </ul>
          <div className="tb-collect-actions">
            <Link className="tb-action" href="/login?next=/my-surveys/create">
              สร้างโครงการ <ArrowRightIcon size={20} />
            </Link>
          </div>
        </div>
        <div className="tb-collect-visual">
          <Image
            src={collectProject}
            alt="ภาพประกอบการสร้างโครงการแบบสอบถาม กำหนดกลุ่มเป้าหมาย และดูสรุปผลลัพธ์"
            className="tb-collect-img"
          />
        </div>
      </div>
    </section>
  );
}
