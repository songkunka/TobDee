'use client';

import { useState } from 'react';
import Link from 'next/link';

export function CommissionAndFeatures() {
  const [showWhy, setShowWhy] = useState(false);

  return (
    <>
      {/* Commission Section (White Rounded Band) */}
      <section
        aria-labelledby="commission-heading"
        className="rounded-t-[32px] bg-white px-5 py-20 sm:py-28"
      >
        <div className="mx-auto max-w-[1040px]">
          <div className="text-center">
            <h2
              id="commission-heading"
              className="text-3xl font-bold leading-tight tracking-tight text-[#111315] sm:text-5xl"
            >
              <span className="block text-[#9ca3af]">ที่อื่นหักค่าคอมทุกงาน</span>
              <span className="mt-1 block">แต่กับเรา คุณได้มากกว่า</span>
            </h2>
          </div>

          <div className="mt-14 grid grid-cols-1 gap-6 md:grid-cols-2">
            <article className="flex flex-col justify-between rounded-[28px] border border-[#e5e7eb] bg-[#f8f9fa] p-8 sm:p-10">
              <div>
                <div className="inline-flex rounded-full bg-white px-3.5 py-1 text-xs font-bold text-[#111315] shadow-xs">
                  0% ค่าคอมแนะนำ
                </div>
                <h3 className="mt-5 text-2xl font-bold text-[#111315]">
                  พาลูกค้าเข้ามาเอง{' '}
                  <strong className="block font-extrabold">รับเต็ม 100%!</strong>
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-[#4b5563]">
                  ชวนลูกค้าผ่านลิงก์โปรไฟล์ของคุณ แล้วใช้เราเป็นแพลตฟอร์มรับงาน
                  ไม่ต้องเสียค่าคอมแนะนำ 0% ตลอดชีวิต ไม่รวมค่าธรรมเนียมการชำระเงิน
                </p>
              </div>

              <div className="mt-6">
                <button
                  type="button"
                  onClick={() => setShowWhy((prev) => !prev)}
                  className="inline-flex h-10 items-center rounded-full border border-[#d1d5db] bg-white px-5 text-xs font-semibold text-[#111315] transition hover:bg-[#f3f4f6]"
                >
                  ทำไมต้องพาลูกค้ามาที่ fastwork? {showWhy ? '▲' : '▼'}
                </button>
                {showWhy && (
                  <p className="mt-3 rounded-2xl bg-white p-4 text-xs leading-relaxed text-[#4b5563]">
                    ลูกค้าจ่ายเงินผ่านระบบ Escrow ปลอดภัยทั้งสองฝ่าย พร้อมสะสมรีวิวจริงและออเดอร์บนโปรไฟล์ของคุณโดยไม่ถูกหักค่าคอมแนะนำ
                  </p>
                )}
              </div>
            </article>

            <article className="flex flex-col justify-between rounded-[28px] border border-[#111315] bg-[#111315] p-8 text-white sm:p-10">
              <div>
                <div className="inline-flex rounded-full bg-white/10 px-3.5 py-1 text-xs font-bold text-white">
                  เพดานค่าแนะนำ $100
                </div>
                <h3 className="mt-5 text-2xl font-bold">
                  ถ้าลูกค้ามาจากเรา?{' '}
                  <strong className="block font-extrabold">
                    ค่าแนะนำเล็กน้อย จากนั้นรับเต็ม 100%
                  </strong>
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-[#d1d5db]">
                  ถ้าเราเป็นคนพาลูกค้ามาให้ เราจะคิดค่าคอมแนะนำ 18% จากยอดที่ลูกค้าจ่าย
                  พอถึงเพดาน $100 แล้ว คุณรับเต็ม 100% ทุกครั้ง ไม่รวมค่าธรรมเนียมการชำระเงิน
                </p>
              </div>

              <div className="mt-6">
                <Link
                  href="/login"
                  className="inline-flex h-10 items-center rounded-full bg-white px-5 text-xs font-semibold text-[#111315] transition hover:bg-white/90"
                >
                  เริ่มต้นใช้งานเลย →
                </Link>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* Dark 4-Feature Showcase ("อะไรที่คุณคิดว่าดี เรามีหมด") */}
      <section
        id="platform"
        aria-labelledby="built-heading"
        className="bg-[#0d1117] px-5 py-24 text-white"
      >
        <div className="mx-auto max-w-[1060px] space-y-20">
          <p id="built-heading" className="text-center text-3xl font-bold sm:text-4xl">
            อะไรที่คุณคิดว่าดี เรามีหมด
          </p>

          {/* Row 1 */}
          <article className="grid grid-cols-1 items-center gap-10 md:grid-cols-2">
            <div className="overflow-hidden rounded-[24px] bg-gradient-to-br from-[#fef3c7] via-[#e0f2fe] to-[#d1fae5] p-6 text-[#111315]">
              <div className="rounded-2xl bg-white p-5 shadow-md">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-[#f97316]" />
                  <div>
                    <p className="text-sm font-bold">boldddd</p>
                    <p className="text-[11px] text-[#6b7280]">@bolddddd · ผู้ติดตาม 5 คน</p>
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-[#e5e7eb] p-3 text-xs">
                    <p className="font-bold text-[#eab308]">★ 5.0</p>
                    <p className="mt-1 text-[#374151]">“ตอบไว งานดีมาก มีหลักฐานเชื่อถือได้”</p>
                    <p className="mt-2 text-[10px] font-semibold text-[#6b7280]">Elena Rossi</p>
                  </div>
                  <div className="rounded-xl border border-[#e5e7eb] p-3 text-xs">
                    <p className="font-bold text-[#eab308]">★ 5.0</p>
                    <p className="mt-1 text-[#374151]">“ตรงบรีฟ งานเรียบร้อย จ้างอีกแน่นอน!”</p>
                    <p className="mt-2 text-[10px] font-semibold text-[#6b7280]">Maya Chen</p>
                  </div>
                </div>
              </div>
            </div>
            <div>
              <h3 className="text-2xl font-bold leading-snug sm:text-3xl">
                เรียบเรียงผลงาน{' '}
                <span className="font-normal text-[#d1d5db]">รวบรวมรีวิว</span>
              </h3>
            </div>
          </article>

          {/* Row 2 */}
          <article className="grid grid-cols-1 items-center gap-10 md:grid-cols-2">
            <div className="order-2 md:order-1">
              <h3 className="text-2xl font-bold leading-snug sm:text-3xl">
                ให้ลูกค้าเจอคุณได้ง่าย{' '}
                <span className="block">
                  เพิ่มโอกาส <span className="font-normal text-[#d1d5db]">รับงาน</span>
                </span>
              </h3>
            </div>
            <div className="order-1 overflow-hidden rounded-[24px] bg-gradient-to-br from-[#e2e8f0] to-[#f8fafc] p-6 text-[#111315] md:order-2">
              <p className="mb-3 text-center text-sm font-semibold text-[#111315]">
                ให้เราช่วยอะไรดี?
              </p>
              <div className="rounded-full bg-white px-4 py-2.5 text-xs text-[#6b7280] shadow-xs">
                🔍 ต้องการทนายตรวจสัญญา
              </div>
              <div className="mt-3 space-y-2.5">
                <div className="rounded-2xl bg-white p-3.5 shadow-xs">
                  <p className="text-xs font-bold">ตรวจสัญญา</p>
                  <p className="mt-0.5 text-[11px] text-[#6b7280]">
                    ตรวจข้อตกลงภายในสัปดาห์ พร้อมแก้ไขและคำแนะนำที่ชัดเจน · ★ 4.9 (28) · เริ่มต้น $12,000
                  </p>
                </div>
                <div className="rounded-2xl bg-white p-3.5 shadow-xs">
                  <p className="text-xs font-bold">ปรึกษากฎหมาย</p>
                  <p className="mt-0.5 text-[11px] text-[#6b7280]">
                    คุยเรื่องสัญญา ความเสี่ยง และโครงสร้างธุรกิจแบบลงมือทำจริง · ★ 4.8 (16)
                  </p>
                </div>
              </div>
            </div>
          </article>

          {/* Row 3 */}
          <article className="grid grid-cols-1 items-center gap-10 md:grid-cols-2">
            <div className="flex flex-col items-center justify-center rounded-[24px] bg-gradient-to-br from-[#e0f2fe] to-[#f8fafc] p-10 text-[#111315]">
              <div className="flex h-24 w-24 items-center justify-center rounded-3xl border-4 border-white bg-[#2563eb] text-4xl text-white shadow-lg">
                🛡️
              </div>
              <div className="mt-6 flex items-center gap-2 text-2xl">
                <span>🇰🇷</span>
                <span>🇺🇸</span>
                <span>🇹🇭</span>
                <span>🇯🇵</span>
                <span>🇪🇺</span>
                <span>🇬🇧</span>
              </div>
            </div>
            <div>
              <h3 className="text-2xl font-bold leading-snug sm:text-3xl">
                อยู่ที่ไหนบนโลกก็รับเงิน{' '}
                <span className="font-normal text-[#d1d5db]">ได้อย่างปลอดภัย</span>
              </h3>
            </div>
          </article>

          {/* Row 4 */}
          <article className="grid grid-cols-1 items-center gap-10 md:grid-cols-2">
            <div className="order-2 md:order-1">
              <h3 className="text-2xl font-bold leading-snug sm:text-3xl">
                จัดการทุกออเดอร์{' '}
                <span className="block font-normal text-[#d1d5db]">ให้เป็นระบบ</span>
              </h3>
            </div>
            <div className="order-1 overflow-hidden rounded-[24px] bg-gradient-to-br from-[#fce7f3] via-[#ede9fe] to-[#e0f2fe] p-6 text-[#111315] md:order-2">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between rounded-xl bg-white px-4 py-3 text-xs shadow-xs">
                  <div>
                    <p className="font-bold">Northline Studio</p>
                    <p className="text-[10px] text-[#6b7280]">ออกแบบและสร้างแลนดิ้งเพจ</p>
                  </div>
                  <span className="font-bold">$34,000</span>
                </div>
                <div className="flex items-center justify-between rounded-xl bg-white px-4 py-3 text-xs shadow-xs">
                  <div>
                    <p className="font-bold">Elena Rossi</p>
                    <p className="text-[10px] text-[#6b7280]">ออกแบบโลโก้และอัตลักษณ์แบรนด์</p>
                  </div>
                  <span className="rounded-full bg-[#dcfce7] px-2.5 py-0.5 text-[10px] font-bold text-[#166534]">
                    จ่ายแล้ว
                  </span>
                </div>
                <div className="rounded-2xl bg-white p-5 shadow-md">
                  <p className="text-xs font-bold text-[#111315]">ใบเสนอราคา</p>
                  <p className="text-[10px] text-[#6b7280]">ใช้ได้ถึง: 21 ส.ค. 2026</p>
                  <p className="mt-2 text-3xl font-extrabold text-[#111315]">$12,000</p>
                  <p className="mt-1 text-[11px] font-semibold text-[#4b5563]">
                    บริการออกแบบโซเชียลมีเดีย
                  </p>
                </div>
              </div>
            </div>
          </article>
        </div>
      </section>

      {/* Bottom App Band */}
      <section
        id="app-band"
        aria-labelledby="app-band-heading"
        className="bg-white px-5 py-24"
      >
        <div className="mx-auto max-w-[820px] text-center">
          <h2
            id="app-band-heading"
            className="text-3xl font-bold tracking-tight text-[#111315] sm:text-5xl"
          >
            เงินอยู่ในอากาศ โอกาสอยู่ใน fastwork.com
          </h2>

          <article className="mx-auto mt-12 grid max-w-[640px] grid-cols-1 items-center gap-6 rounded-[28px] border border-[#e5e7eb] bg-[#f8f9fa] p-8 text-left sm:grid-cols-[1.2fr_0.8fr]">
            <div>
              <p className="text-lg font-bold text-[#111315]">fastwork.com</p>
              <p className="text-xs text-[#6b7280]">Portfolio &amp; Jobs</p>

              <dl className="mt-5 grid grid-cols-3 gap-2 border-y border-[#e5e7eb] py-3 text-xs">
                <div>
                  <dt className="text-[#6b7280]">ราคา</dt>
                  <dd className="mt-0.5 font-bold text-[#111315]">ฟรี</dd>
                </div>
                <div>
                  <dt className="text-[#6b7280]">ใช้ได้บน</dt>
                  <dd className="mt-0.5 font-bold text-[#111315]">iOS &amp; Android</dd>
                </div>
                <div>
                  <dt className="text-[#6b7280]">หมวดหมู่</dt>
                  <dd className="mt-0.5 font-bold text-[#111315]">ธุรกิจ</dd>
                </div>
              </dl>

              <div className="mt-5 flex flex-wrap gap-2.5">
                <Link
                  href="/login"
                  className="inline-flex h-9 items-center rounded-lg bg-[#111315] px-4 text-xs font-semibold text-white"
                >
                  App Store
                </Link>
                <Link
                  href="/login"
                  className="inline-flex h-9 items-center rounded-lg border border-[#d1d5db] bg-white px-4 text-xs font-semibold text-[#111315]"
                >
                  Google Play
                </Link>
              </div>
            </div>

            <div className="flex flex-col items-center justify-center rounded-2xl border border-[#e5e7eb] bg-white p-5">
              <div className="grid h-28 w-28 grid-cols-5 gap-1 rounded-xl border border-[#e5e7eb] p-3">
                {[1, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 1].map(
                  (cell, idx) => (
                    <span
                      key={idx}
                      className={`rounded-[2px] ${cell ? 'bg-[#111315]' : 'bg-transparent'}`}
                    />
                  )
                )}
              </div>
              <span className="mt-3 text-[11px] font-medium text-[#6b7280]">
                สแกนเพื่อดาวน์โหลด
              </span>
            </div>
          </article>
        </div>
      </section>
    </>
  );
}
