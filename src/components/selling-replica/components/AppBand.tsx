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
            หรือนักศึกษาที่ทำโครงงาน คุณเริ่มได้ด้วยการเลือกบทบาท
            “สร้างแบบสอบถามและเก็บข้อมูล” หลังสมัคร
          </p>
          <p>ตอนนี้ตั้งค่าโปรไฟล์ได้แล้ว ส่วนหน้าสร้างแบบสอบถามยังอยู่ระหว่างพัฒนา</p>
        </div>
        <Link className="tb-action" href="/register">
          สมัครเพื่อเก็บข้อมูล <ArrowRightIcon size={20} />
        </Link>
      </div>
    </section>
  );
}
