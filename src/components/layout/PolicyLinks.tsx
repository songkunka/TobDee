import Link from 'next/link';

export function PolicyLinks() {
  return (
    <nav aria-label="ข้อกำหนดและนโยบาย" className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm font-medium">
      <Link href="/terms">ข้อกำหนดการใช้บริการ</Link>
      <Link href="/privacy">ประกาศความเป็นส่วนตัว</Link>
      <Link href="/ethics">จริยธรรมการวิจัย</Link>
      <Link href="/refund">นโยบายการคืนเงิน</Link>
      <Link href="/cookies">นโยบายคุกกี้</Link>
    </nav>
  );
}
