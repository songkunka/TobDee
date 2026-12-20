import Link from 'next/link';
import { ArrowRightIcon } from './Icons';

export function AppBand() {
  return (
    <section className="tb-collect" id="collect" aria-labelledby="collect-title">
      <div className="tb-container">
        <div>
          <h2 id="collect-title">เริ่มเก็บข้อมูลด้วยการสร้างโครงการ</h2>
          <p>
            ไม่ว่าจะเป็นเจ้าของร้านที่อยากฟังลูกค้า ทีมที่กำลังพัฒนาสินค้า
            หรือนักศึกษาที่ทำโครงงาน ใช้บัญชีเดิมได้เลย</p>
          <p>เข้าสู่ระบบ → ตั้งชื่อโครงการและระบุสิ่งที่อยากรู้ → เลือกหมวดหมู่แล้วบันทึกโครงการ</p>
          <p>ระบบยังอยู่ในช่วงทดลอง การสร้างโครงการไม่ได้รับประกันว่าจะมีผู้ตอบ</p>
        </div>
        <Link className="tb-action" href="/login?next=/my-surveys/create">
          สร้างโครงการ <ArrowRightIcon size={20} />
        </Link>
      </div>
    </section>
  );
}
