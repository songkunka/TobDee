'use client';

import { useState } from 'react';
import Link from 'next/link';
import { FastworkLogo } from '@/components/fastwork/FastworkLogo';

export function FastworkHeader() {
  const [showBanner, setShowBanner] = useState(true);

  return (
    <>
      {showBanner && (
        <div
          role="region"
          aria-label="ดาวน์โหลดแอป"
          className="relative flex items-center justify-center gap-3 bg-[#111315] px-10 py-2.5 text-xs text-white"
        >
          <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-white text-[#111315]">
            <svg width="13" height="13" viewBox="0 0 28 28" fill="none" aria-hidden="true">
              <circle cx="14" cy="9" r="3" stroke="#111315" strokeWidth="2.5" />
              <circle cx="9" cy="18" r="3" stroke="#111315" strokeWidth="2.5" />
              <circle cx="19" cy="18" r="3" stroke="#111315" strokeWidth="2.5" />
            </svg>
          </span>
          <p className="m-0 text-white/95">
            แอป fastwork.com มาแล้ว{' '}
            <a
              href="#app-band"
              className="ml-1.5 font-semibold text-white underline underline-offset-4 hover:text-white/80"
            >
              ดาวน์โหลดแอป →
            </a>
          </p>
          <button
            type="button"
            aria-label="ปิดแบนเนอร์แอป"
            onClick={() => setShowBanner(false)}
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-white/70 transition hover:bg-white/10 hover:text-white"
          >
            ✕
          </button>
        </div>
      )}

      <header className="sticky top-4 z-50 mx-auto max-w-[1060px] px-4 pt-3">
        <div className="flex items-center justify-between gap-3 rounded-full border border-black/[0.06] bg-white/75 px-3 py-2 shadow-[0_8px_30px_rgba(0,0,0,0.06)] backdrop-blur-xl">
          <Link
            href="/"
            aria-label="หน้าแรก fastwork"
            className="inline-flex items-center rounded-full px-3 py-1 transition hover:bg-black/[0.04]"
          >
            <FastworkLogo />
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="ภาษา: ไทย"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#e5e7eb] bg-white/90 px-3 text-xs font-semibold text-[#111315] transition hover:bg-[#f3f4f6]"
            >
              <span aria-hidden="true">🌐</span>
              <span>TH</span>
              <span className="text-[10px] text-[#6b7280]">▾</span>
            </button>

            <Link
              href="/login"
              className="inline-flex h-9 items-center justify-center rounded-full bg-[#111315] px-5 text-xs font-semibold text-white transition hover:bg-[#23272e] active:scale-[0.97]"
            >
              เริ่มเลย
            </Link>
          </div>
        </div>
      </header>
    </>
  );
}
