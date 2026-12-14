import React from 'react';
import { TOBDEE_PILLARS } from '../data/tobdeeLanding';

export const PlatformSection: React.FC = () => {
  return (
    <section
      className="tb-dark-section tb-reveal bg-[#1D2B26] px-5 py-20 text-white sm:px-10 sm:py-24"
      aria-labelledby="platform-heading"
    >
      <div className="mx-auto max-w-5xl space-y-12">
        <header className="mx-auto max-w-2xl space-y-3 text-center">
          <span className="inline-flex rounded-full bg-[#20A477]/20 px-3.5 py-1 text-xs font-semibold text-[#A5E3D6]">
            {TOBDEE_PILLARS.subtitle}
          </span>
          <h2
            id="platform-heading"
            className="text-3xl font-bold tracking-tight text-white sm:text-4xl"
          >
            {TOBDEE_PILLARS.heading}
          </h2>
        </header>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {TOBDEE_PILLARS.items.map((item, idx) => (
            <div
              key={item.title}
              className="rounded-2xl border border-white/10 bg-white/5 p-6 text-left transition hover:border-[#20A477]/60 hover:bg-white/10"
            >
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#147A63] text-xs font-bold text-white">
                0{idx + 1}
              </span>
              <h3 className="mt-4 text-base font-bold text-white">
                {item.title}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#D4E3DC]">
                {item.desc}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
