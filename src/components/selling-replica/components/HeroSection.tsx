import React, { useEffect, useState } from 'react';
import {
  TOBDEE_HERO_COPY,
  TOBDEE_ORBIT_CARDS,
  type TobDeeOrbitCard,
} from '../data/tobdeeLanding';
import { DoubleChevronDownIcon } from './Icons';

interface HeroSectionProps {
  onGetStarted: () => void;
}

function SurveyMiniCard({
  card,
  floatClass,
}: {
  card: TobDeeOrbitCard;
  floatClass?: string;
}) {
  return (
    <article
      className={`tb-orbit-card ${floatClass ?? ''} ${card.offsetClass}`}
      style={{ '--card-rot': `${card.rotate}deg` } as React.CSSProperties}
    >
      <div className="space-y-2">
        <span className="inline-flex items-center rounded-full bg-[#E6EFEB] px-2.5 py-0.5 text-[11px] font-bold text-[#147A63]">
          {card.category}
        </span>
        <p className="text-[13px] font-bold leading-snug text-[#1D2B26]">
          {card.title}
        </p>
      </div>
      <div className="mt-3 flex items-end justify-between gap-2 border-t border-[#E6EFEB] pt-2.5">
        <div>
          <span className="block text-lg font-extrabold leading-none text-[#147A63]">
            {card.reward}
          </span>
          <p className="mt-1 text-[11px] text-[#4B6359]">{card.duration}</p>
        </div>
        <span className="shrink-0 rounded-full bg-[#FAFCFB] px-2 py-0.5 text-[10px] font-semibold text-[#147A63] ring-1 ring-[#D4E3DC]">
          {card.tag}
        </span>
      </div>
    </article>
  );
}

export const HeroSection: React.FC<HeroSectionProps> = ({ onGetStarted }) => {
  const [accentIdx, setAccentIdx] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setAccentIdx((prev) => (prev + 1) % TOBDEE_HERO_COPY.accentWords.length);
    }, 2400);
    return () => window.clearInterval(id);
  }, []);

  const leftCards = TOBDEE_ORBIT_CARDS.filter((c) => c.side === 'left');
  const rightCards = TOBDEE_ORBIT_CARDS.filter((c) => c.side === 'right');
  const mobileCards = TOBDEE_ORBIT_CARDS.slice(0, 4);

  const handleScrollDown = () => {
    const showcase = document.getElementById('showcase');
    if (showcase) {
      showcase.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <section
      className="tb-hero"
      aria-labelledby="tobdee-hero-heading"
    >
      <div className="mx-auto grid w-full max-w-[1380px] items-center gap-10 lg:grid-cols-[240px_1fr_240px] xl:grid-cols-[260px_1fr_260px]">
        {/* Left Safe-Zone Cards (Desktop) */}
        <div className="hidden flex-col gap-5 lg:flex" aria-hidden="true">
          {leftCards.map((card, i) => (
            <SurveyMiniCard
              key={card.id}
              card={card}
              floatClass={i % 2 === 0 ? 'is-floating-a' : 'is-floating-b'}
            />
          ))}
        </div>

        {/* Center Hero Copy & CTAs */}
        <header className="mx-auto flex max-w-2xl flex-col items-center text-center">
          <span className="mb-5 inline-flex items-center rounded-full border border-[#D4E3DC] bg-white px-3.5 py-1 text-xs font-semibold text-[#147A63] shadow-xs">
            AI-Powered Ethical Research Marketplace
          </span>

          <h1
            id="tobdee-hero-heading"
            className="text-4xl font-bold leading-tight tracking-tight text-[#1D2B26] sm:text-5xl xl:text-[54px]"
          >
            <span className="block">{TOBDEE_HERO_COPY.headingLine1}</span>
            <span className="mt-2 block">
              {TOBDEE_HERO_COPY.headingLine2Prefix}{' '}
              <em className="inline-block rounded-2xl bg-[#E6EFEB] px-3.5 py-0.5 not-italic text-[#147A63]">
                {TOBDEE_HERO_COPY.accentWords[accentIdx]}
              </em>
            </span>
          </h1>

          <p className="mt-5 max-w-xl text-sm leading-relaxed text-[#4B6359] sm:text-base">
            {TOBDEE_HERO_COPY.subtitle}
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <div className="tb-comet-wrap">
              <span className="tb-comet-glow" aria-hidden="true" />
              <button
                type="button"
                onClick={onGetStarted}
                className="tb-comet-btn"
              >
                {TOBDEE_HERO_COPY.ctaPrimary}
              </button>
            </div>
            <button
              type="button"
              onClick={handleScrollDown}
              className="rounded-full border border-[#D4E3DC] bg-white px-6 py-3 text-sm font-semibold text-[#1D2B26] transition hover:border-[#147A63] hover:bg-[#F2F8F5]"
            >
              {TOBDEE_HERO_COPY.ctaSecondary}
            </button>
          </div>

          <button
            type="button"
            onClick={handleScrollDown}
            className="mt-10 inline-flex flex-col items-center gap-1 text-xs font-medium text-[#4B6359] transition hover:text-[#147A63]"
          >
            <span>{TOBDEE_HERO_COPY.scrollCue}</span>
            <span className="h-4 w-4">
              <DoubleChevronDownIcon />
            </span>
          </button>
        </header>

        {/* Right Safe-Zone Cards (Desktop) */}
        <div className="hidden flex-col gap-5 lg:flex" aria-hidden="true">
          {rightCards.map((card, i) => (
            <SurveyMiniCard
              key={card.id}
              card={card}
              floatClass={i % 2 === 0 ? 'is-floating-b' : 'is-floating-a'}
            />
          ))}
        </div>
      </div>

      {/* Mobile / Tablet 2x2 Grid below CTAs */}
      <div
        className="mx-auto mt-10 grid w-full max-w-xl grid-cols-1 gap-4 sm:grid-cols-2 lg:hidden"
        aria-label="ตัวอย่างแบบสอบถาม"
      >
        {mobileCards.map((card) => (
          <SurveyMiniCard
            key={card.id}
            card={{ ...card, rotate: 0, offsetClass: '' }}
          />
        ))}
      </div>
    </section>
  );
};
