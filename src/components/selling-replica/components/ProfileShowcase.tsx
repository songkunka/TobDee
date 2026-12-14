import React, { useState } from 'react';
import { TOBDEE_SHOWCASE } from '../data/tobdeeLanding';
import { ArrowRightIcon, TobDeeWordmark } from './Icons';

interface ProfileShowcaseProps {
  onGetStarted: () => void;
}

export const ProfileShowcase: React.FC<ProfileShowcaseProps> = ({
  onGetStarted,
}) => {
  const [activeTab, setActiveTab] = useState<'respondent' | 'researcher'>(
    'respondent',
  );

  const currentTab =
    TOBDEE_SHOWCASE.tabs.find((t) => t.id === activeTab) ??
    TOBDEE_SHOWCASE.tabs[0];

  return (
    <section
      id="showcase"
      className="tb-reveal bg-[#FFFFFF] px-5 py-16 sm:px-10 sm:py-24"
    >
      <div className="mx-auto max-w-5xl space-y-10">
        {/* Heading + 2-Tab Switcher */}
        <div className="space-y-5 text-center">
          <h2 className="text-3xl font-bold tracking-tight text-[#1D2B26] sm:text-4xl">
            {TOBDEE_SHOWCASE.heading}
          </h2>
          <p className="text-sm text-[#4B6359] sm:text-base">
            {TOBDEE_SHOWCASE.subtitle}
          </p>

          <div
            role="tablist"
            aria-label="มุมมองการใช้งานตอบดี"
            className="mx-auto inline-flex rounded-full border border-[#D4E3DC] bg-[#E6EFEB] p-1.5"
          >
            {TOBDEE_SHOWCASE.tabs.map((tab) => {
              const selected = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(tab.id)}
                  style={{ color: selected ? '#FFFFFF' : '#1D2B26' }}
                  className={`rounded-full px-5 py-2 text-xs font-semibold transition sm:text-sm ${
                    selected
                      ? 'bg-[#147A63] shadow-sm'
                      : 'hover:bg-white/60'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Interactive Mockup Card */}
        <div className="grid items-center gap-8 rounded-[24px] border border-[#D4E3DC] bg-[#FAFCFB] p-6 sm:p-10 lg:grid-cols-[1.05fr_1fr]">
          <div className="space-y-5 text-left">
            <span className="inline-flex items-center rounded-full bg-[#E6EFEB] px-3 py-1 text-xs font-bold text-[#147A63]">
              {currentTab.label}
            </span>
            <h3 className="text-2xl font-bold leading-snug text-[#1D2B26]">
              {currentTab.headline}
            </h3>
            <ul className="space-y-3 text-sm text-[#4B6359]">
              {currentTab.bullets.map((bullet) => (
                <li key={bullet} className="flex items-start gap-2.5">
                  <span
                    className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#20A477]"
                    aria-hidden="true"
                  />
                  <span>{bullet}</span>
                </li>
              ))}
            </ul>

            <div className="pt-2">
              <button
                type="button"
                onClick={onGetStarted}
                style={{ color: '#FFFFFF' }}
                className="inline-flex items-center gap-2 rounded-full bg-[#147A63] px-6 py-3 text-sm font-semibold transition hover:bg-[#106551]"
              >
                <span>เริ่มเลย</span>
                <ArrowRightIcon size={16} />
              </button>
            </div>
          </div>

          {/* Visual Brand CI Preview Frame */}
          {activeTab === 'respondent' ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {/* Mobile Card 1: Rewards */}
              <div className="rounded-[22px] border border-[#D4E3DC] bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <TobDeeWordmark />
                  <span className="rounded-full bg-[#E6EFEB] px-2.5 py-0.5 text-[11px] font-bold text-[#147A63]">
                    Rewards
                  </span>
                </div>
                <p className="mt-5 text-xs text-[#4B6359]">ยอดสะสมของคุณ</p>
                <p className="mt-1 text-3xl font-extrabold text-[#1D2B26]">
                  528.00 ฿
                </p>
                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#E6EFEB]">
                  <div className="h-full w-3/4 rounded-full bg-[#20A477]" />
                </div>
                <div className="mt-4 space-y-2 border-t border-[#E6EFEB] pt-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[#4B6359]">พฤติกรรมแอปการเงิน</span>
                    <span className="font-bold text-[#147A63]">+25.00 ฿</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#4B6359]">ความเห็น Streaming</span>
                    <span className="font-bold text-[#147A63]">+30.00 ฿</span>
                  </div>
                </div>
              </div>

              {/* Mobile Card 2: Available Surveys */}
              <div className="rounded-[22px] border border-[#D4E3DC] bg-white p-5 shadow-sm">
                <p className="text-xs font-bold uppercase tracking-wider text-[#147A63]">
                  Available Surveys
                </p>
                <div className="mt-3 space-y-2.5">
                  <div className="rounded-xl border border-[#E6EFEB] bg-[#FAFCFB] p-3">
                    <p className="text-xs font-bold text-[#1D2B26]">
                      แนวโน้มการใช้ AI ในชีวิตประจำวัน
                    </p>
                    <p className="mt-1 text-[11px] text-[#4B6359]">
                      7–9 นาที · <strong className="text-[#147A63]">฿20.00</strong>
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#E6EFEB] bg-[#FAFCFB] p-3">
                    <p className="text-xs font-bold text-[#1D2B26]">
                      พฤติกรรมการใช้ TikTok Shop
                    </p>
                    <p className="mt-1 text-[11px] text-[#4B6359]">
                      10 นาที · <strong className="text-[#147A63]">฿35.00</strong>
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#E6EFEB] bg-[#FAFCFB] p-3">
                    <p className="text-xs font-bold text-[#1D2B26]">
                      ความพึงพอใจบริการ Delivery
                    </p>
                    <p className="mt-1 text-[11px] text-[#4B6359]">
                      6 นาที · <strong className="text-[#147A63]">฿20.00</strong>
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-[22px] border border-[#D4E3DC] bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between border-b border-[#E6EFEB] pb-4">
                <TobDeeWordmark />
                <span className="rounded-full bg-[#E6EFEB] px-3 py-1 text-[11px] font-bold text-[#147A63]">
                  Researcher Dashboard
                </span>
              </div>
              <div className="mt-5 grid grid-cols-3 gap-3 text-left">
                <div className="rounded-xl bg-[#FAFCFB] p-3 ring-1 ring-[#E6EFEB]">
                  <p className="text-[11px] text-[#4B6359]">แบบสอบถาม</p>
                  <p className="mt-1 text-xl font-extrabold text-[#1D2B26]">12</p>
                </div>
                <div className="rounded-xl bg-[#FAFCFB] p-3 ring-1 ring-[#E6EFEB]">
                  <p className="text-[11px] text-[#4B6359]">คำตอบคุณภาพ</p>
                  <p className="mt-1 text-xl font-extrabold text-[#147A63]">98.4%</p>
                </div>
                <div className="rounded-xl bg-[#FAFCFB] p-3 ring-1 ring-[#E6EFEB]">
                  <p className="text-[11px] text-[#4B6359]">AI Screening</p>
                  <p className="mt-1 text-sm font-bold text-[#20A477]">ผ่านเกณฑ์</p>
                </div>
              </div>
              <div className="mt-4 rounded-xl border border-[#E6EFEB] bg-[#FAFCFB] p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#1D2B26]">
                    พฤติกรรมการใช้ TikTok Shop
                  </span>
                  <span className="font-bold text-[#147A63]">342 / 400</span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#E6EFEB]">
                  <div className="h-full w-[85%] rounded-full bg-[#147A63]" />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
