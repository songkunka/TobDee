import Link from 'next/link';
import { ArrowRightIcon } from './Icons';

export function AppBand() {
  return (
    <section className="tb-collect" id="collect" aria-labelledby="collect-title">
      <div className="tb-container">
        <div>
          <h2 id="collect-title">อยากเก็บข้อมูลจากใคร?</h2>
          <p>
            ไม่ว่าจะเป็นเจ้าของร้านที่อยากฟังลูกค้า ทีมที่กำลังพัฒนาสินค้า
            หรือนักศึกษาที่ทำโครงงาน หลังเข้าสู่ระบบให้เลือก “ไปเก็บข้อมูล” เพื่อดูโครงการหรือเริ่มสร้างแบบสอบถามด้วยบัญชีเดิม</p>
        </div>
        <Link className="tb-action" href="/register">
          สมัครเพื่อเก็บข้อมูล <ArrowRightIcon size={20} />
        </Link>
      </div>
    </section>
  );
}
