'use client';

import { useState } from 'react';
import Link from 'next/link';

interface ShowcaseProfile {
  occupation: string;
  name: string;
  handle: string;
  followers: string;
  bio: string;
  earned: string;
  orders: string;
  rehires: string;
  rating: string;
  skills: string[];
  location: string;
  bannerGradient: string;
  bannerText: string;
  avatarBg: string;
  initials: string;
  services: { title: string; price: string; sold: string; rating: string }[];
  portfolioTitles: string[];
}

const PROFILES: ShowcaseProfile[] = [
  {
    occupation: 'Sound Composer',
    name: 'Chapavich Temnitikul',
    handle: '@phil_wc',
    followers: 'ผู้ติดตาม 142K คน',
    bio: 'Film composer with six Best Original Score awards, scoring features, series and documentaries across Thailand and Asia.',
    earned: '฿5M+',
    orders: '104',
    rehires: '45',
    rating: '★4.8',
    skills: ['Film Scoring', 'Original Soundtrack', 'Sound Design'],
    location: 'Bangkok, Thailand',
    bannerGradient: 'linear-gradient(120deg, #dc2626 0%, #450a0a 100%)',
    bannerText: 'MUSIC COMPOSER',
    avatarBg: '#7f1d1d',
    initials: 'CT',
    services: [
      { title: 'Custom Short Film & Commercial Scoring', price: '฿15,000', sold: 'ขายแล้ว 18', rating: '4.8 (14)' },
      { title: 'Feature Film / Series Original Score & Sound Design', price: '฿500,000', sold: 'ขายแล้ว 12', rating: '5.0 (10)' },
      { title: 'Original Soundtrack & Ambient Music Production', price: '฿20,000', sold: 'ขายแล้ว 7', rating: '4.9 (6)' },
    ],
    portfolioTitles: ['You & Me & Me OST', 'Malila Score', 'Live Orchestra'],
  },
  {
    occupation: 'Photographer',
    name: 'Weng Kitsana',
    handle: '@weng_studio',
    followers: 'ผู้ติดตาม 58K คน',
    bio: 'Editorial, commercial fashion & lifestyle photographer capturing campaigns in Bangkok and San Francisco.',
    earned: '฿2.4M+',
    orders: '86',
    rehires: '31',
    rating: '★4.9',
    skills: ['Fashion Shoot', 'Editorial Portrait', 'Color Grading'],
    location: 'San Francisco, USA',
    bannerGradient: 'linear-gradient(120deg, #ea580c 0%, #7c2d12 100%)',
    bannerText: 'EDITORIAL PHOTO',
    avatarBg: '#9a3412',
    initials: 'WK',
    services: [
      { title: 'Lookbook & Brand Campaign Photography', price: '฿25,000', sold: 'ขายแล้ว 22', rating: '4.9 (19)' },
      { title: 'Executive & Artist Portrait Session', price: '฿12,000', sold: 'ขายแล้ว 41', rating: '5.0 (30)' },
    ],
    portfolioTitles: ['Red Silhouette', 'Studio Minimal', 'Campaign 2026'],
  },
  {
    occupation: 'Video Editor',
    name: 'LEOBEER',
    handle: '@leobeer_cut',
    followers: 'ผู้ติดตาม 39K คน',
    bio: 'AI-assisted commercial video editor & motion storyteller delivering high-retention edits for brands.',
    earned: '฿1.8M+',
    orders: '142',
    rehires: '64',
    rating: '★4.9',
    skills: ['AI Video Editing', 'Color & Sound', 'Short-form Reels'],
    location: 'Bangkok, Thailand',
    bannerGradient: 'linear-gradient(120deg, #374151 0%, #111827 100%)',
    bannerText: 'VIDEO & MOTION',
    avatarBg: '#1f2937',
    initials: 'LB',
    services: [
      { title: 'Commercial Brand Film & AI Post-Production', price: '฿18,000', sold: 'ขายแล้ว 35', rating: '4.9 (28)' },
      { title: 'High-Retention Social Video Pack (5 Clips)', price: '฿9,500', sold: 'ขายแล้ว 52', rating: '4.8 (40)' },
    ],
    portfolioTitles: ['Set Behind Scenes', 'AI Commercial', 'Product Launch'],
  },
  {
    occupation: 'Graphic Designer',
    name: 'MOD SUPACHA',
    handle: '@mod_design',
    followers: 'ผู้ติดตาม 67K คน',
    bio: 'Brand identity & visual system designer crafting memorable marks, packaging, and campaign key visuals.',
    earned: '฿3.1M+',
    orders: '119',
    rehires: '51',
    rating: '★4.9',
    skills: ['Brand Identity', 'Key Visual', 'Packaging System'],
    location: 'Bangkok, Thailand',
    bannerGradient: 'linear-gradient(120deg, #0284c7 0%, #0c4a6e 100%)',
    bannerText: 'BRAND DESIGN',
    avatarBg: '#0369a1',
    initials: 'MS',
    services: [
      { title: 'Complete Brand Identity & Guidelines', price: '฿35,000', sold: 'ขายแล้ว 29', rating: '5.0 (24)' },
      { title: 'Packaging & Retail Box Design', price: '฿14,000', sold: 'ขายแล้ว 38', rating: '4.9 (31)' },
    ],
    portfolioTitles: ['EV Campaign KV', 'Minimal Label', 'Brand Book'],
  },
  {
    occupation: 'AI Automation',
    name: 'Karn Kraipasit',
    handle: '@karn_ai',
    followers: 'ผู้ติดตาม 24K คน',
    bio: 'Workflow automation & LLM integration specialist helping teams automate operations cleanly.',
    earned: '฿1.5M+',
    orders: '63',
    rehires: '28',
    rating: '★5.0',
    skills: ['AI Agents', 'n8n / Make', 'Custom RAG'],
    location: 'Bangkok, Thailand',
    bannerGradient: 'linear-gradient(120deg, #4f46e5 0%, #1e1b4b 100%)',
    bannerText: 'AI WORKFLOWS',
    avatarBg: '#3730a3',
    initials: 'KK',
    services: [
      { title: 'Custom AI Assistant & Workflow Integration', price: '฿28,000', sold: 'ขายแล้ว 19', rating: '5.0 (15)' },
    ],
    portfolioTitles: ['CRM Copilot', 'Auto Support', 'Doc Pipeline'],
  },
  {
    occupation: 'Web Developer',
    name: 'Bold Sarunyoo',
    handle: '@bold_web',
    followers: 'ผู้ติดตาม 41K คน',
    bio: 'Design engineer building fast, expressive Next.js web experiences and conversion-focused landing pages.',
    earned: '฿2.9M+',
    orders: '92',
    rehires: '40',
    rating: '★4.9',
    skills: ['Next.js', 'TypeScript', 'Interactive UI'],
    location: 'Bangkok, Thailand',
    bannerGradient: 'linear-gradient(120deg, #0f766e 0%, #134e4a 100%)',
    bannerText: 'WEB ENGINEERING',
    avatarBg: '#115e59',
    initials: 'BS',
    services: [
      { title: 'Custom Interactive Brand Website (Next.js)', price: '฿45,000', sold: 'ขายแล้ว 21', rating: '4.9 (18)' },
    ],
    portfolioTitles: ['Resort Experience', 'SaaS Landing', 'Design System'],
  },
];

const INLINE_AVATARS = [
  { label: 'JOB', bg: '#334155' },
  { label: 'KK', bg: '#1e293b' },
  { label: 'CT', bg: '#7f1d1d' },
  { label: 'TR', bg: '#475569' },
  { label: 'PM', bg: '#0f172a' },
  { label: 'BW', bg: '#115e59' },
];

const PROFILE_TABS = ['ผลงาน', 'บริการ', 'รีวิว', 'เกี่ยวกับ'] as const;

export function ProfileShowcase() {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [innerTab, setInnerTab] = useState<(typeof PROFILE_TABS)[number]>('ผลงาน');
  const active = PROFILES[selectedIdx];

  return (
    <section id="people" className="bg-white px-5 pb-20 pt-16 sm:pt-24">
      <div className="mx-auto max-w-[1160px]">
        <div className="text-center">
          <h2 className="flex flex-wrap items-center justify-center gap-3 text-3xl font-bold tracking-tight text-[#23272e] sm:text-5xl">
            <span>สุดท้ายแล้ว คนก็ยังต้องการ คน</span>
            <span className="inline-flex items-center -space-x-2.5">
              {INLINE_AVATARS.map((av) => (
                <span
                  key={av.label}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border-2 border-white text-[10px] font-bold text-white shadow-xs sm:h-11 sm:w-11"
                  style={{ backgroundColor: av.bg }}
                >
                  {av.label}
                </span>
              ))}
            </span>
          </h2>

          <p className="mx-auto mt-4 max-w-[540px] text-xs leading-relaxed text-[#6b7280] sm:text-sm">
            ลูกค้าไม่ได้ซื้อแค่ผลงาน แต่ซื้อความเชี่ยวชาญ ประสบการณ์ รสนิยม และความไว้วางใจ
            เพราะแบบนี้ พอร์ตโฟลิโอของคุณจึงสำคัญกว่าที่เคย
          </p>
        </div>

        <div
          id="profile-showcase"
          aria-label="ตัวอย่างโปรไฟล์ fastwork"
          className="mt-14 grid grid-cols-1 gap-8 lg:grid-cols-[240px_1fr] lg:items-start"
        >
          {/* Left Occupation Selector */}
          <div
            role="tablist"
            aria-label="อาชีพ"
            className="flex flex-row gap-3 overflow-x-auto pb-2 lg:flex-col lg:gap-4 lg:pt-28"
          >
            {PROFILES.map((p, idx) => {
              const isSelected = idx === selectedIdx;
              return (
                <button
                  key={p.occupation}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSelectedIdx(idx)}
                  className={`shrink-0 text-left text-lg font-medium transition sm:text-2xl ${
                    isSelected
                      ? 'font-bold text-[#111315]'
                      : 'text-[#9ca3af] hover:text-[#4b5563]'
                  }`}
                >
                  {p.occupation}
                </button>
              );
            })}
          </div>

          {/* Right Profile Card Mockup */}
          <div
            role="tabpanel"
            className="rounded-[28px] border border-[#e5e7eb] bg-white p-5 shadow-[0_18px_50px_rgba(0,0,0,0.05)] sm:p-8"
          >
            <p className="text-xs text-[#9ca3af]">โปรไฟล์ {active.name}</p>

            <div className="mt-4 grid grid-cols-1 gap-6 md:grid-cols-[1.15fr_0.85fr]">
              <div>
                <div className="flex items-start gap-4">
                  <div
                    className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-full text-lg font-bold text-white"
                    style={{ backgroundColor: active.avatarBg }}
                  >
                    {active.initials}
                    <span
                      className="absolute bottom-0.5 right-0.5 h-3.5 w-3.5 rounded-full border-2 border-white bg-[#22c55e]"
                      aria-hidden="true"
                    />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-[#111315]">{active.name}</h3>
                    <p className="text-xs text-[#6b7280]">
                      <span className="underline">{active.handle}</span> · จองชื่อ · {active.followers}
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-[#4b5563]">{active.bio}</p>
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-4 divide-x divide-[#e5e7eb] rounded-2xl border border-[#e5e7eb] py-3 text-center">
                  <div>
                    <strong className="block text-sm font-bold text-[#111315]">{active.earned}</strong>
                    <span className="text-[10px] text-[#6b7280]">รายได้</span>
                  </div>
                  <div>
                    <strong className="block text-sm font-bold text-[#111315]">{active.orders}</strong>
                    <span className="text-[10px] text-[#6b7280]">ออเดอร์</span>
                  </div>
                  <div>
                    <strong className="block text-sm font-bold text-[#111315]">{active.rehires}</strong>
                    <span className="text-[10px] text-[#6b7280]">จ้างซ้ำ</span>
                  </div>
                  <div>
                    <strong className="block text-sm font-bold text-[#111315]">{active.rating}</strong>
                    <span className="text-[10px] text-[#6b7280]">คะแนน</span>
                  </div>
                </div>
              </div>

              <div>
                <div
                  className="flex h-32 items-center justify-center rounded-2xl p-4 text-center text-xl font-black tracking-wider text-white/90"
                  style={{ background: active.bannerGradient }}
                >
                  {active.bannerText}
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {active.skills.map((skill) => (
                      <span
                        key={skill}
                        className="rounded-full border border-[#e5e7eb] px-2.5 py-0.5 text-[10px] font-medium text-[#4b5563]"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                  <span className="text-[10px] text-[#6b7280]">📍 {active.location}</span>
                </div>
              </div>
            </div>

            {/* Inner Profile Tabs */}
            <div className="mt-6 flex gap-6 border-b border-[#e5e7eb] text-xs font-semibold">
              {PROFILE_TABS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setInnerTab(t)}
                  className={`border-b-2 pb-2.5 transition ${
                    innerTab === t
                      ? 'border-[#111315] text-[#111315]'
                      : 'border-transparent text-[#9ca3af] hover:text-[#4b5563]'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-[1.2fr_0.8fr]">
              <div className="grid grid-cols-3 gap-3">
                {active.portfolioTitles.map((title, i) => (
                  <div
                    key={title}
                    className="flex aspect-[3/4] items-end rounded-2xl p-3 text-xs font-semibold text-white"
                    style={{
                      background:
                        i === 0
                          ? 'linear-gradient(160deg, #f59e0b 0%, #92400e 100%)'
                          : i === 1
                            ? 'linear-gradient(160deg, #3f6212 0%, #14532d 100%)'
                            : 'linear-gradient(160deg, #374151 0%, #111827 100%)',
                    }}
                  >
                    <span className="line-clamp-2 drop-shadow-xs">{title}</span>
                  </div>
                ))}
              </div>

              <div>
                <div className="mb-3 flex items-center justify-between text-xs">
                  <h4 className="font-bold text-[#111315]">บริการ</h4>
                  <span className="text-[#6b7280]">ดูทั้งหมด</span>
                </div>
                <div className="space-y-2.5">
                  {active.services.map((srv) => (
                    <div
                      key={srv.title}
                      className="flex items-center gap-3 rounded-xl border border-[#e5e7eb] p-2.5"
                    >
                      <div
                        className="h-12 w-14 shrink-0 rounded-lg"
                        style={{ background: active.bannerGradient }}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[#111315]">
                          {srv.title}
                        </p>
                        <p className="mt-0.5 text-[10px] text-[#6b7280]">
                          <strong className="text-[#111315]">{srv.price}</strong> · {srv.sold} · ★ {srv.rating}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Floating Pill Counter */}
        <div className="mt-10 flex justify-center">
          <div className="inline-flex flex-wrap items-center justify-center gap-3 rounded-full border border-[#e5e7eb] bg-white px-4 py-2 shadow-sm">
            <span className="inline-flex -space-x-2">
              {INLINE_AVATARS.slice(0, 4).map((av) => (
                <span
                  key={av.label}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-white text-[8px] font-bold text-white"
                  style={{ backgroundColor: av.bg }}
                >
                  {av.label}
                </span>
              ))}
            </span>
            <span className="text-xs font-medium text-[#374151]">
              3,788 คนกำลังโชว์ผลงานของตัวเอง
            </span>
            <Link
              href="/login"
              className="rounded-full bg-[#111315] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#23272e]"
            >
              เริ่มเลย
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
