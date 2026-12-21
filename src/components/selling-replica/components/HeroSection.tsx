import Image from 'next/image';
import Link from 'next/link';
import { ArrowRightIcon } from './Icons';
import respondent from '../respondent.webp';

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
        </div>
        <Image className="tb-illustration" src={respondent} alt="ภาพประกอบผู้ตอบแบบสอบถามผ่านโทรศัพท์มือถือและรับค่าตอบแทน" priority />
      </div>
    </section>
  );
}
