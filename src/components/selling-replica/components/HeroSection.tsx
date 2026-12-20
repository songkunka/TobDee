import Image from 'next/image';
import Link from 'next/link';
import { ArrowRightIcon } from './Icons';
import respondent from '../respondent.svg';

export function HeroSection() {
  return (
    <section className="tb-hero" aria-labelledby="tobdee-hero-heading">
      <div className="tb-container tb-hero-layout">
        <div>
          <h1 id="tobdee-hero-heading">
            ตอบแบบสอบถาม
            <span className="block">แชร์มุมมองของคุณ</span>
          </h1>
          <p className="tb-intro">
            ตอบดีเป็นตัวกลางเชื่อมคนตอบแบบสอบถามกับคนที่อยากเก็บข้อมูล
            เลือกดูหัวข้อที่สนใจ หรือสร้างโครงการเพื่อสำรวจความคิดเห็นด้วยบัญชีเดียว
          </p>
          <div className="tb-choices">
            <Link className="tb-action" href="/login?next=/surveys">
              ตอบแบบสอบถาม <ArrowRightIcon size={20} />
            </Link>
            <Link className="tb-action tb-secondary" href="/login?next=/my-surveys/create">เก็บข้อมูล</Link>
          </div>
          <p className="tb-notice">
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6">
              <circle cx="10" cy="10" r="8" />
              <path d="M10 9v5m0-9v2" />
            </svg>
            ช่วงทดลอง (Sandbox) ดูรายละเอียดได้ การส่งคำตอบจำกัดเฉพาะการทดสอบ รางวัลเป็นยอดทดลอง ไม่มีการจ่ายหรือถอนเงินจริง
          </p>
        </div>
        <Image className="tb-illustration" src={respondent} alt="ภาพประกอบผู้ตอบแบบสอบถามผ่านโทรศัพท์มือถือ" priority />
      </div>
    </section>
  );
}
