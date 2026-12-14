import React from 'react';
import { TOBDEE_COMPARISON } from '../data/tobdeeLanding';
import { ArrowRightIcon } from './Icons';

interface CommissionSectionProps {
  onGetStarted: () => void;
}

export const CommissionSection: React.FC<CommissionSectionProps> = ({
  onGetStarted,
}) => {
  return (
    <section
      className="tb-reveal bg-[#FAFCFB] px-5 py-16 sm:px-10 sm:py-24"
      aria-labelledby="commission-heading"
    >
      <div className="mx-auto max-w-5xl space-y-10">
        <div className="text-center">
          <h2
            id="commission-heading"
            className="text-3xl font-bold tracking-tight text-[#1D2B26] sm:text-4xl"
          >
            {TOBDEE_COMPARISON.headingLead}{' '}
            <span className="text-[#147A63]">
              {TOBDEE_COMPARISON.headingAccent}
            </span>
          </h2>
        </div>

        <div className="grid items-stretch gap-6 md:grid-cols-2">
          {/* Traditional */}
          <div className="rounded-[24px] border border-[#D4E3DC] bg-white p-7 text-left shadow-xs">
            <span className="inline-flex rounded-full bg-[#F1F5F3] px-3 py-1 text-xs font-semibold text-[#4B6359]">
              {TOBDEE_COMPARISON.traditional.badge}
            </span>
            <h3 className="mt-4 text-xl font-bold text-[#1D2B26]">
              {TOBDEE_COMPARISON.traditional.title}
            </h3>
            <ul className="mt-4 space-y-3 text-sm text-[#4B6359]">
              {TOBDEE_COMPARISON.traditional.points.map((point) => (
                <li key={point} className="flex items-start gap-2.5">
                  <span className="mt-1 text-xs font-bold text-[#9CA3AF]">✕</span>
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* TobDee */}
          <div className="rounded-[24px] border-2 border-[#147A63] bg-[#E6EFEB] p-7 text-left shadow-sm">
            <span className="inline-flex rounded-full bg-[#147A63] px-3 py-1 text-xs font-bold text-white">
              {TOBDEE_COMPARISON.tobdee.badge}
            </span>
            <h3 className="mt-4 text-xl font-bold text-[#1D2B26]">
              {TOBDEE_COMPARISON.tobdee.title}
            </h3>
            <ul className="mt-4 space-y-3 text-sm text-[#1D2B26]">
              {TOBDEE_COMPARISON.tobdee.points.map((point) => (
                <li key={point} className="flex items-start gap-2.5">
                  <span className="mt-1 text-xs font-bold text-[#147A63]">✓</span>
                  <span>{point}</span>
                </li>
              ))}
            </ul>

            <div className="mt-6">
              <button
                type="button"
                onClick={onGetStarted}
                style={{ color: '#FFFFFF' }}
                className="inline-flex items-center gap-2 rounded-full bg-[#147A63] px-6 py-2.5 text-sm font-semibold transition hover:bg-[#106551]"
              >
                <span>เริ่มเลย</span>
                <ArrowRightIcon size={15} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
