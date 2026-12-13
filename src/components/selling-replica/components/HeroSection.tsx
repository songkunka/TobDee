import React, { useEffect, useMemo, useRef, useState } from 'react';
import { assetUrl } from '../data/assets';
import { HERO_ACCENT_GLYPHS } from '../data/heroAccents';
import { COMPACT_HERO_SLOTS, HERO_CARDS, HeroCardConfig } from '../data/hero';
import { SellingCopy } from '../data/i18n';
import { DoubleChevronDownIcon } from './Icons';

interface HeroSectionProps {
  copy: SellingCopy;
  onGetStarted: () => void;
}

const REF_W = 1512;
const REF_H = 779;
const REF_CY = REF_H / 2;

function getCardAngle(card: { left: number; top: number; width: number; height: number }): number {
  const cx = (card.left / 100) * REF_W + card.width / 2;
  const cy = (card.top / 100) * REF_H + card.height / 2;
  return Math.atan2(cy - REF_CY, cx - REF_W / 2);
}

function getRingPhase(ms: number): { phase: 'idle' | 'rewind' | 'surge' | 'after'; t: number } {
  if (ms < 900) return { phase: 'idle', t: 0 };
  if (ms >= 1380) return { phase: 'after', t: 1 };
  const p = (ms - 900) / 480;
  return p < 0.48 ? { phase: 'rewind', t: p / 0.48 } : { phase: 'surge', t: (p - 0.48) / 0.52 };
}

function getRingAngle(ms: number): number {
  const baseSpeed = (Math.PI * 2) / 32000;
  const base = ms * baseSpeed;
  const p = getRingPhase(ms);
  const rewindRad = (-14 * Math.PI) / 180;
  const surgeRad = (140 * Math.PI) / 180;
  if (p.phase === 'idle') return base;
  if (p.phase === 'rewind') return base + rewindRad * (1 - (1 - p.t) ** 5);
  if (p.phase === 'surge') {
    const r = rewindRad * (1 - p.t * p.t);
    const s = surgeRad * (1 - (1 - p.t) ** 3);
    return base + r + s;
  }
  return 1380 * baseSpeed + surgeRad + (ms - 1380) * baseSpeed * 22;
}

function getRingRadius(ms: number): number {
  const p = getRingPhase(ms);
  if (p.phase === 'idle' || p.phase === 'after') return 248;
  if (p.phase === 'rewind') return 248 - 60 * (1 - (1 - p.t) ** 5);
  return 188 + 60 * (1 - (1 - p.t) ** 3);
}

function getRingBlur(ms: number): number {
  const p = getRingPhase(ms);
  if (p.phase === 'idle' || p.phase === 'after') return 0;
  if (p.phase === 'rewind') return 5.5 * (1 - (1 - p.t) ** 5);
  return 5.5 * (1 - p.t) ** 2;
}

export const HeroSection: React.FC<HeroSectionProps> = ({ copy, onGetStarted }) => {
  const trackRef = useRef<HTMLElement>(null);
  const heroRef = useRef<HTMLDivElement>(null);
  const orbitRef = useRef<HTMLDivElement>(null);

  const [isSplashDone, setIsSplashDone] = useState(false);
  const [isExpanding, setIsExpanding] = useState(false);
  const [cardZOrders, setCardZOrders] = useState<Record<string, number>>({});
  const [glyphIdx, setGlyphIdx] = useState(1); // start on 'คุณ' then cycle
  const [glyphPhase, setGlyphPhase] = useState<'idle' | 'draw-out' | 'draw-in'>('idle');

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;
    let cancelled = false;
    let timer = 0;
    let phase: 'idle' | 'draw-out' | 'draw-in' = 'idle';
    let first = true;

    const step = () => {
      if (cancelled) return;
      if (phase === 'idle') {
        const delay = first ? 2200 : 1400;
        first = false;
        timer = window.setTimeout(() => {
          if (cancelled) return;
          phase = 'draw-out';
          setGlyphPhase('draw-out');
          step();
        }, delay);
      } else if (phase === 'draw-out') {
        timer = window.setTimeout(() => {
          if (cancelled) return;
          setGlyphIdx((prev) => (prev + 1) % HERO_ACCENT_GLYPHS.length);
          phase = 'draw-in';
          setGlyphPhase('draw-in');
          step();
        }, 900);
      } else {
        timer = window.setTimeout(() => {
          if (cancelled) return;
          phase = 'idle';
          setGlyphPhase('idle');
          step();
        }, 900);
      }
    };

    step();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  const activeGlyph = HERO_ACCENT_GLYPHS[glyphIdx] ?? HERO_ACCENT_GLYPHS[0];
  const glyphWidthEm = `${activeGlyph.width / 64}em`;
  const glyphPhaseClass =
    glyphPhase === 'idle' ? 'is-idle' : glyphPhase === 'draw-out' ? 'is-drawing-out' : 'is-drawing-in';

  const normalizedCards = useMemo(
    () =>
      HERO_CARDS.map((c) => ({
        piece: c,
        leftPct: (c.left / REF_W) * 100,
        topPct: (c.top / REF_H) * 100,
        width: c.width,
        height: c.height,
        rotate: c.rotate,
        enterDelay: c.enterDelay,
      })),
    []
  );

  const ringOrder = useMemo(() => {
    const sorted = [...normalizedCards].sort(
      (a, b) =>
        getCardAngle({ left: a.leftPct, top: a.topPct, width: a.width, height: a.height }) -
        getCardAngle({ left: b.leftPct, top: b.topPct, width: b.width, height: b.height })
    );
    return Object.fromEntries(sorted.map((c, idx) => [c.piece.id, idx]));
  }, [normalizedCards]);

  const computeOrbitOffset = (
    c: (typeof normalizedCards)[number],
    idx: number,
    stageW: number,
    rotOffset: number,
    radius: number,
    adaptNarrow: boolean
  ) => {
    const cx = stageW / 2;
    const angle = -Math.PI / 2 + (idx / normalizedCards.length) * Math.PI * 2 + rotOffset;
    const tx = cx + radius * Math.cos(angle);
    const ty = REF_CY + radius * Math.sin(angle);
    const rawLeft = (c.leftPct / 100) * REF_W;
    const rawRight = REF_W - rawLeft - c.width;
    const shift = adaptNarrow && stageW < 1280 ? Math.max(0, (1280 - stageW) * 0.35) : 0;
    const cardCx = adaptNarrow
      ? c.leftPct < 50
        ? rawLeft - shift + c.width / 2
        : stageW - (rawRight - shift) - c.width / 2
      : rawLeft + c.width / 2;
    const cardCy = (c.topPct / 100) * REF_H + c.height / 2;
    const rotToCenter = (Math.atan2(REF_CY - ty, cx - tx) * 180) / Math.PI;
    return {
      x: `${Math.round(tx - cardCx)}px`,
      y: `${Math.round(ty - cardCy)}px`,
      rotate: Math.round((rotToCenter - 90) * 10) / 10,
    };
  };

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 600px)');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (mq.matches || reduced) {
      setIsExpanding(true);
      setIsSplashDone(true);
      return;
    }

    const start = performance.now();
    let raf = 0;
    let expandSet = false;

    const tick = (now: number) => {
      const elapsed = now - start;
      const orbit = orbitRef.current;
      if (!orbit) return;

      if (elapsed >= 1164 && !expandSet) {
        expandSet = true;
        setIsExpanding(true);
      }

      if (elapsed >= 1950) {
        orbit.style.removeProperty('--ring-motion-blur');
        setIsSplashDone(true);
        return;
      }

      orbit.style.setProperty('--ring-motion-blur', `${getRingBlur(elapsed).toFixed(2)}px`);
      const stageW = orbit.clientWidth || window.innerWidth;
      const rot = getRingAngle(elapsed);
      const rad = getRingRadius(elapsed);

      normalizedCards.forEach((c) => {
        const el = orbit.querySelector(`[data-orbit-id="${c.piece.id}"]`) as HTMLElement | null;
        if (!el) return;
        const pos = computeOrbitOffset(c, ringOrder[c.piece.id] ?? 0, stageW, rot, rad, true);
        el.style.setProperty('--orbit-enter-x', pos.x);
        el.style.setProperty('--orbit-enter-y', pos.y);
        el.style.setProperty('--orbit-start-rot', `${pos.rotate}deg`);
      });

      raf = window.requestAnimationFrame(tick);
    };

    raf = window.requestAnimationFrame(tick);
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [normalizedCards, ringOrder]);

  useEffect(() => {
    let raf = 0;
    const updateExit = () => {
      raf = 0;
      const track = trackRef.current;
      const hero = heroRef.current;
      if (!track || !hero) return;
      const rect = track.getBoundingClientRect();
      const topPad = Math.max(0, -parseFloat(getComputedStyle(hero).top) || 0);
      const span = Math.max(1, rect.height - window.innerHeight - topPad);
      const opacity = 1 - Math.min(span, Math.max(0, -rect.top - topPad)) / span;
      hero.style.setProperty('--exit-opacity', String(opacity));
      hero.style.pointerEvents = opacity < 0.05 ? 'none' : '';
    };
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(updateExit);
    };
    updateExit();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  const bringToFront = (id: string) => {
    setCardZOrders((prev) => {
      const maxZ = Math.max(1, ...Object.values(prev));
      return { ...prev, [id]: maxZ + 1 };
    });
  };

  const formatMeta = (c: HeroCardConfig) => {
    const roleLabel = c.role ? copy.hero.professions[c.role] : null;
    return [roleLabel, c.location].filter(Boolean).join(' · ');
  };

  const handleScrollDown = () => {
    const target = document.getElementById('future-heading')?.closest('.start-selling-future');
    if (target) {
      window.scrollTo({
        top: window.scrollY + target.getBoundingClientRect().top,
        behavior: 'smooth',
      });
    }
  };

  const compactCards = COMPACT_HERO_SLOTS.map((slot) => ({
    ...slot,
    piece: HERO_CARDS.find((h) => h.id === slot.id)!,
  }));

  return (
    <section
      ref={trackRef}
      className="hero-track fw-hero"
      aria-labelledby="start-selling-heading"
      data-start-selling-scene="active"
      data-start-selling-render="active"
    >
      <div
        ref={heroRef}
        className={`hero fw-hero ${isSplashDone ? 'is-ring-splash-done' : ''}`}
        style={{ '--exit-opacity': 1 } as React.CSSProperties}
      >
        {/* Desktop orbital cards */}
        <div
          ref={orbitRef}
          className={`orbit from-ring fw-hero ${isExpanding ? 'is-expanding' : ''} ${
            isSplashDone ? 'is-splash-done' : ''
          }`}
          aria-label={copy.hero.cards}
        >
          <div className="orbit-stage fw-hero">
            <div className="orbit-stage-3d fw-hero">
              {normalizedCards.map((c) => {
                const initPos = computeOrbitOffset(
                  c,
                  ringOrder[c.piece.id] ?? 0,
                  REF_W,
                  0,
                  248,
                  false
                );
                const leftPx = (c.leftPct / 100) * REF_W;
                const rightPx = REF_W - leftPx - c.width;
                const isLeft = c.leftPct < 50;
                const scatterX = isLeft ? '-48vw' : '48vw';
                const scatterY = c.topPct < 25 ? '-22vh' : c.topPct > 55 ? '32vh' : isLeft ? '10vh' : '-8vh';

                return (
                  <article
                    key={c.piece.id}
                    className={`orbit-card fw-hero ${c.piece.float ? 'float' : ''}`}
                    data-orbit-id={c.piece.id}
                    data-orbit-side={isLeft ? 'left' : 'right'}
                    onMouseEnter={() => bringToFront(c.piece.id)}
                    style={
                      {
                        left: `${c.leftPct}%`,
                        top: `${c.topPct}%`,
                        width: `${c.width}px`,
                        height: `${c.height}px`,
                        '--orbit-left-px': `${leftPx}px`,
                        '--orbit-right-px': `${rightPx}px`,
                        '--orbit-rot': `${c.rotate}deg`,
                        '--orbit-start-rot': `${initPos.rotate}deg`,
                        '--orbit-enter-x': initPos.x,
                        '--orbit-enter-y': initPos.y,
                        '--ring-scale': 76 / c.width,
                        '--orbit-enter-delay': `${8 + c.enterDelay * 28}ms`,
                        '--scatter-x': scatterX,
                        '--scatter-y': scatterY,
                        zIndex: cardZOrders[c.piece.id] ?? 1,
                      } as React.CSSProperties
                    }
                  >
                    <div className="card-hit fw-hero">
                      <span className="profile fw-hero">
                        <span className="profile-cover fw-hero">
                          <picture className="fw-hero">
                            <img
                              src={assetUrl(c.piece.cover)}
                              alt=""
                              decoding="async"
                              draggable={false}
                              className="fw-hero"
                            />
                          </picture>
                        </span>
                        <span className="profile-body fw-hero">
                          <span className="avatar-row fw-hero">
                            <span className="avatar fw-hero">
                              <picture className="fw-hero">
                                <img
                                  src={assetUrl(c.piece.avatar)}
                                  alt=""
                                  decoding="async"
                                  draggable={false}
                                  className="fw-hero"
                                />
                              </picture>
                              <img
                                className="online fw-hero"
                                src={assetUrl('/selling/profile/online.svg')}
                                alt=""
                                draggable={false}
                              />
                            </span>
                          </span>
                          <span className="profile-info fw-hero">
                            <strong className="profile-name fw-hero">{c.piece.name}</strong>
                            <span className="profile-role fw-hero">{formatMeta(c.piece)}</span>
                          </span>
                        </span>
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </div>

        {/* Mobile compact floating cards */}
        <div className="mobile-deck fw-hero" aria-label={copy.hero.cards}>
          {compactCards.map(({ slot, piece, rotate }) => (
            <article
              key={slot}
              className={`orbit-card fw-hero ${slot}`}
              style={{ '--orbit-rot': `${rotate}deg` } as React.CSSProperties}
            >
              <span className="profile fw-hero">
                <span className="profile-cover fw-hero">
                  <picture className="fw-hero">
                    <img
                      src={assetUrl(piece.cover)}
                      alt=""
                      decoding="async"
                      draggable={false}
                      className="fw-hero"
                    />
                  </picture>
                </span>
                <span className="profile-body fw-hero">
                  <span className="avatar-row fw-hero">
                    <span className="avatar fw-hero">
                      <picture className="fw-hero">
                        <img
                          src={assetUrl(piece.avatar)}
                          alt=""
                          decoding="async"
                          draggable={false}
                          className="fw-hero"
                        />
                      </picture>
                      <img
                        className="online fw-hero"
                        src={assetUrl('/selling/profile/online.svg')}
                        alt=""
                        draggable={false}
                      />
                    </span>
                  </span>
                  <span className="profile-info fw-hero">
                    <strong className="profile-name fw-hero">{piece.name}</strong>
                    <span className="profile-role fw-hero">{formatMeta(piece)}</span>
                  </span>
                </span>
              </span>
            </article>
          ))}
        </div>

        {/* Hero Copy & CTAs */}
        <header className="hero-copy fw-hero">
          <div className="hero-copy-main fw-hero">
            <h1 id="start-selling-heading" className="fw-hero">
              <span className="fw-hero">{copy.hero.headingLead}</span>
              <span className="hero-title fw-hero">
                <span className="fw-hero">{copy.hero.headingWhat}</span>
                <em
                  className={`script-accent is-vector is-stroke ${glyphPhaseClass} fw-accent`}
                  aria-label={activeGlyph.label}
                  style={{ width: glyphWidthEm, height: '1.15625em' }}
                >
                  <span className="sizer fw-accent" aria-hidden="true" />
                  <span className="frame fw-accent" aria-hidden="true" style={{ width: glyphWidthEm }}>
                    <span
                      className="paint fw-accent"
                      style={{
                        inset: `${activeGlyph.paintTop} ${activeGlyph.paintRight} ${activeGlyph.paintBottom} ${activeGlyph.paintLeft}`,
                      }}
                    >
                      {activeGlyph.paths.map((d, i) => (
                        <svg
                          key={`${activeGlyph.label}-${i}`}
                          fill="none"
                          xmlns="http://www.w3.org/2000/svg"
                          className={`accent-svg is-idle-frame is-idle-frame-${i} fw-accent`}
                          viewBox={activeGlyph.viewBox}
                        >
                          {activeGlyph.fills?.[i] && (
                            <path className="accent-fill fw-accent" fill="currentColor" d={activeGlyph.fills[i]} />
                          )}
                          <path
                            className="accent-path fw-accent"
                            pathLength={1}
                            stroke="currentColor"
                            strokeWidth={6.5}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d={d}
                          />
                        </svg>
                      ))}
                    </span>
                  </span>
                </em>
                <span className="fw-hero">{copy.hero.headingCanDo}</span>
              </span>
            </h1>
            <p className="fw-hero">{copy.hero.subtitle}</p>
          </div>

          <div className="hero-cta-stack fw-hero">
            <div className="hero-cta fw-hero">
              <button type="button" className="fw-hero" onClick={onGetStarted}>
                <span className="hero-cta-band fw-hero" aria-hidden="true">
                  <span className="hero-cta-comet fw-hero">
                    <span className="hero-cta-glow fw-hero" />
                    <span className="hero-cta-core fw-hero" />
                  </span>
                </span>
                <span className="hero-cta-face fw-hero">{copy.common.getStarted}</span>
              </button>
            </div>
            <a
              className="hero-cta-secondary fw-hero"
              href="https://inspire.fastwork.com"
              target="_blank"
              rel="noopener noreferrer"
            >
              {copy.common.secondaryCta}
            </a>
          </div>
        </header>

        <button type="button" className="scroll-cue fw-hero" onClick={handleScrollDown}>
          <span className="scroll-float fw-hero">
            <span className="scroll-label fw-hero">{copy.hero.scrollDown}</span>
            <DoubleChevronDownIcon />
          </span>
        </button>
      </div>
    </section>
  );
};
