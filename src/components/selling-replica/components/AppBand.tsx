import React from 'react';
import Link from 'next/link';
import { ArrowRightIcon, TobDeeWordmark } from './Icons';

interface AppBandProps {
  onGetStarted: () => void;
}

export const AppBand: React.FC<AppBandProps> = ({ onGetStarted }) => {
  return (
    <section
      className="tb-reveal bg-[#E6EFEB] px-5 py-20 text-[#1D2B26] sm:px-10 sm:py-24"
      aria-label="เริ่มต้นใช้งาน TobDee"
    >
      <div className="mx-auto max-w-4xl rounded-[28px] border border-[#D4E3DC] bg-white px-6 py-12 text-center shadow-sm sm:px-12 sm:py-16">
        <div className="flex justify-center">
          <TobDeeWordmark />
        </div>
        <h2 className="mt-6 text-2xl font-bold tracking-tight text-[#1D2B26] sm:text-4xl">
          ทุกคำตอบมีมูลค่า ทุกงานวิจัยมีมาตรฐาน
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-sm text-[#4B6359]">
          สมัครสมาชิกหรือเข้าสู่ระบบครั้งเดียว เลือกเป็นได้ทั้งผู้ตอบแบบสอบถามและผู้สร้างแบบสอบถาม
        </p>

        <div className="mt-7 flex justify-center">
          <button
            type="button"
            onClick={onGetStarted}
            style={{ color: '#FFFFFF' }}
            className="inline-flex items-center gap-2 rounded-full bg-[#147A63] px-8 py-3.5 text-base font-semibold shadow-md transition hover:bg-[#106551]"
          >
            <span>เริ่มเลย</span>
            <ArrowRightIcon size={18} />
          </button>
        </div>

        <footer className="mt-10 flex flex-wrap items-center justify-center gap-5 border-t border-[#E6EFEB] pt-6 text-xs text-[#4B6359]">
          <span>© 2026 TobDee (ตอบดี)</span>
          <Link href="/terms" className="underline hover:text-[#1D2B26]">
            ข้อกำหนดการใช้บริการ
          </Link>
          <Link href="/privacy" className="underline hover:text-[#1D2B26]">
            ประกาศความเป็นส่วนตัว (PDPA)
          </Link>
        </footer>
      </div>
    </section>
  );
};
