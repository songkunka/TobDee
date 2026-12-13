import React, { useEffect, useRef, useState } from 'react';
import {
  assetUrl,
  UNDERLINE_PATHS,
  UNDERLINE_VIEWBOX,
  ZERO_MARK_FRAMES,
} from '../data/assets';
import { SellingCopy } from '../data/i18n';
import { FastworkMark } from './Icons';

interface CommissionSectionProps {
  copy: SellingCopy;
  onGetStarted: () => void;
}

const BENEFIT_ICONS = [
  '/selling/commission/why-bring/reputation.svg',
  '/selling/commission/why-bring/payment.svg',
  '/selling/commission/why-bring/folder.svg',
];

export const CommissionSection: React.FC<CommissionSectionProps> = ({
  copy,
  onGetStarted,
}) => {
  const sectionRef = useRef<HTMLElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  const [entering, setEntering] = useState(false);
  const [shrinking, setShrinking] = useState(false);
  const [underlinePhase, setUnderlinePhase] = useState<'hidden' | 'enter' | 'idle'>('hidden');
  const [whyOpen, setWhyOpen] = useState(false);

  // Referral fee visual animation state
  const [avatarShown, setAvatarShown] = useState(false);
  const [msgShown, setMsgShown] = useState(false);
  const [typedMsg, setTypedMsg] = useState('');
  const [feeShown, setFeeShown] = useState(false);
  const [earnedUsd, setEarnedUsd] = useState(0);
  const [feePercent, setFeePercent] = useState(18);
  const [progressPct, setProgressPct] = useState(0);
  const [resetting, setResetting] = useState(false);

  // Scroll enter / shrink + underline animation trigger
  useEffect(() => {
    let raf = 0;
    let underlineTimer = 0;

    const update = () => {
      raf = 0;
      const sec = sectionRef.current;
      const card = cardRef.current;
      if (!sec || !card) return;
      const vh = window.innerHeight;
      const rect = card.getBoundingClientRect();

      // Enter shrink: card top approaches top of viewport
      const enterStart = vh * 0.9;
      const enterEnd = vh * 0.15;
      const enterProgress =
        rect.top >= enterStart
          ? 1
          : rect.top <= enterEnd
            ? 0
            : (rect.top - enterEnd) / (enterStart - enterEnd);

      // Exit shrink: card bottom leaves viewport
      const exitStart = vh * 0.85;
      const exitEnd = vh * 0.35;
      const exitProgress =
        rect.bottom >= exitStart
          ? 0
          : rect.bottom <= exitEnd
            ? 1
            : (exitStart - rect.bottom) / (exitStart - exitEnd);

      sec.style.setProperty('--commission-enter-shrink', String(enterProgress));
      sec.style.setProperty('--commission-shrink', String(exitProgress));
      setEntering(enterProgress > 0.02);
      setShrinking(exitProgress > 0.02);
    };

    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });

    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setUnderlinePhase((prev) => {
            if (prev === 'hidden') {
              underlineTimer = window.setTimeout(() => setUnderlinePhase('idle'), 900);
              return 'enter';
            }
            return prev;
          });
        }
      },
      { threshold: 0.25 }
    );
    if (sectionRef.current) obs.observe(sectionRef.current);

    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.clearTimeout(underlineTimer);
      obs.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  // Referral fee visual beat loop
  useEffect(() => {
    let cancelled = false;
    const timers: number[] = [];
    const sleep = (ms: number) =>
      new Promise<boolean>((resolve) => {
        const id = window.setTimeout(() => resolve(!cancelled), ms);
        timers.push(id);
      });

    const msg = copy.commission.message;

    const runLoop = async () => {
      while (!cancelled) {
        setResetting(true);
        setAvatarShown(false);
        setMsgShown(false);
        setTypedMsg('');
        setFeeShown(false);
        setEarnedUsd(0);
        setFeePercent(18);
        setProgressPct(0);

        if (!(await sleep(120))) return;
        setResetting(false);
        setAvatarShown(true);
        if (!(await sleep(240))) return;
        setMsgShown(true);

        for (let i = 1; i <= msg.length; i++) {
          setTypedMsg(msg.slice(0, i));
          if (!(await sleep(34))) return;
        }

        if (!(await sleep(240))) return;
        setFeeShown(true);
        if (!(await sleep(500))) return;

        // Animate $0 -> $100 cap and 18% -> 0%
        const steps = 28;
        for (let s = 1; s <= steps; s++) {
          const t = s / steps;
          const eased = 1 - (1 - t) ** 3;
          setEarnedUsd(Math.round(eased * 100));
          setProgressPct(Math.round(eased * 100));
          if (s >= steps - 2) setFeePercent(0);
          if (!(await sleep(38))) return;
        }
        setEarnedUsd(100);
        setFeePercent(0);
        setProgressPct(100);

        if (!(await sleep(2800))) return;
      }
    };

    runLoop();
    return () => {
      cancelled = true;
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [copy.commission.message]);

  useEffect(() => {
    if (!whyOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setWhyOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [whyOpen]);

  return (
    <>
      <section
        ref={sectionRef}
        className={`commission ${entering ? 'entering' : ''} ${shrinking ? 'shrinking' : ''}`}
        aria-labelledby="commission-heading"
        data-start-selling-scene="active"
      >
        <div className="commission-track">
          <div className="commission-sticky">
            <div ref={cardRef} className="commission-card">
              <div className="commission-inner">
                <div className="commission-header">
                  <h2 id="commission-heading">
                    <span className="commission-title-muted">{copy.commission.titleBase}</span>{' '}
                    <span className="commission-title-accent">
                      {copy.commission.titleAccent}{' '}
                      <span
                        className={`commission-underline ${
                          underlinePhase === 'enter'
                            ? 'enter'
                            : underlinePhase === 'idle'
                              ? 'idle'
                              : ''
                        }`}
                        aria-hidden="true"
                      >
                        {UNDERLINE_PATHS.map((d, i) => (
                          <svg
                            key={i}
                            className={`underline-frame frame-${i}`}
                            viewBox={UNDERLINE_VIEWBOX}
                            preserveAspectRatio="none"
                          >
                            <path d={d} pathLength={1} />
                          </svg>
                        ))}
                      </span>
                    </span>
                  </h2>
                </div>

                <div className="commission-rows">
                  {/* Direct Client Row */}
                  <div className="commission-row is-direct">
                    <div className="commission-visual-column">
                      <div className="client-diagram" aria-hidden="true">
                        <div className="client-pill">
                          <span className="client-faces">
                            <img
                              loading="lazy"
                              decoding="async"
                              src={assetUrl('/selling/commission/client-avatar-1.png')}
                              alt=""
                            />
                            <img
                              loading="lazy"
                              decoding="async"
                              src={assetUrl('/selling/commission/client-avatar-2.png')}
                              alt=""
                            />
                            <img
                              loading="lazy"
                              decoding="async"
                              src={assetUrl('/selling/commission/client-avatar-3.png')}
                              alt=""
                            />
                          </span>
                          <span>{copy.commission.yourClient}</span>
                        </div>
                        <img
                          loading="lazy"
                          decoding="async"
                          className="client-arrow"
                          src={assetUrl('/selling/commission/direct-client-arrow.svg')}
                          alt=""
                        />
                        <span className="zero-mark" aria-hidden="true">
                          {ZERO_MARK_FRAMES.map((paths, frameIdx) => (
                            <svg
                              key={frameIdx}
                              className={`zero-frame frame-${frameIdx}`}
                              fill="none"
                              viewBox="0 0 107.498 98.0007"
                              xmlns="http://www.w3.org/2000/svg"
                            >
                              {paths.map((d, pi) => (
                                <path
                                  key={pi}
                                  d={d}
                                  stroke="#2B313B"
                                  strokeWidth={pi === 0 ? 8 : 4.8}
                                  strokeLinecap={pi === 0 ? undefined : 'round'}
                                />
                              ))}
                            </svg>
                          ))}
                        </span>
                      </div>
                    </div>

                    <div className="commission-copy is-direct-copy">
                      <h3>
                        <span>{copy.commission.yourClientQuestion}</span>{' '}
                        <strong>{copy.commission.forever}</strong>
                      </h3>
                      <p>{copy.commission.directBody}</p>
                      <button
                        type="button"
                        className="why-link"
                        onClick={() => setWhyOpen(true)}
                      >
                        {copy.commission.why}
                        <svg className="why-link-chevron" viewBox="0 0 16 16" aria-hidden="true">
                          <path d="M6 3.33333L10 8L6 12.6667" />
                        </svg>
                      </button>
                    </div>
                  </div>

                  <div className="commission-divider">
                    <span />
                  </div>

                  {/* Referral Row */}
                  <div className="commission-row is-referral">
                    <div className="commission-visual-column">
                      <div className="fee-visual-scale" style={{ '--visual-scale': 0.8 } as React.CSSProperties}>
                        <div
                          className={`fee-visual ${resetting ? 'resetting' : ''}`}
                          aria-hidden="true"
                        >
                          <div className="fee-visual-beat">
                            <span className={`fee-avatar is-large ${avatarShown ? 'shown' : ''}`}>
                              <img
                                loading="lazy"
                                decoding="async"
                                src={assetUrl('/selling/commission/avatar-john.jpg')}
                                alt=""
                              />
                            </span>
                            <div className="fee-visual-stack">
                              <div className={`fee-message ${msgShown ? 'shown' : ''}`}>
                                <p>
                                  {typedMsg}
                                  <span className="typing-caret" />
                                </p>
                              </div>
                              <div className={`referral-fee ${feeShown ? 'shown' : ''}`}>
                                <p className="referral-label">{copy.commission.referralFee}</p>
                                <div className="referral-card">
                                  <div className="referral-row">
                                    <div className="referral-earned">
                                      <span className="earned-line">
                                        <span>{copy.commission.earnedFrom}</span>{' '}
                                        <span className="client-chip">
                                          <span className="fee-avatar is-small">
                                            <img
                                              loading="lazy"
                                              decoding="async"
                                              src={assetUrl('/selling/commission/avatar-john.jpg')}
                                              alt=""
                                            />
                                          </span>{' '}
                                          John
                                        </span>
                                      </span>
                                      <span className="earned-amount">
                                        <strong>${earnedUsd} USD</strong> <span>/100</span>
                                      </span>
                                    </div>
                                    <strong className="fee-percent">{feePercent}%</strong>
                                  </div>
                                  <div className="fee-progress">
                                    <span style={{ width: `${progressPct}%`, transition: 'width 0.12s linear' }}>
                                      <i />
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="commission-copy is-referral-copy">
                      <h3>
                        <span className="copy-desktop">{copy.commission.foundDesktop}</span>{' '}
                        <span className="copy-compact">{copy.commission.foundCompact}</span>{' '}
                        <strong>{copy.commission.referralOnly}</strong>
                      </h3>
                      <p>{copy.commission.referralBody}</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="commission-runway" aria-hidden="true" />
        </div>
      </section>

      {/* Slide-over Why Bring Clients Modal */}
      <div
        className={`why-bring ${whyOpen ? 'is-open' : ''}`}
        role="presentation"
        aria-hidden={!whyOpen}
      >
        <button
          type="button"
          className="why-bring-backdrop"
          aria-label={copy.why.closeDialog}
          onClick={() => setWhyOpen(false)}
        />
        <div
          className="why-bring-panel"
          role="dialog"
          aria-modal="true"
          aria-labelledby="why-bring-title"
        >
          <button
            type="button"
            className="why-bring-close"
            aria-label={copy.why.closeDialog}
            onClick={() => setWhyOpen(false)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6.5 6.5L17.5 17.5M17.5 6.5L6.5 17.5" />
            </svg>
          </button>

          <div className="why-bring-body">
            <div className="why-bring-header">
              <FastworkMark className="why-bring-mark" />
              <div className="why-bring-intro">
                <h2 id="why-bring-title">{copy.why.title}</h2>
                <p>{copy.why.intro}</p>
              </div>
            </div>

            <ul className="why-bring-list">
              {copy.why.benefits.map(([title, desc], idx) => (
                <React.Fragment key={title}>
                  {idx > 0 && (
                    <li className="why-bring-divider" aria-hidden="true">
                      <img
                        loading="lazy"
                        decoding="async"
                        src={assetUrl('/selling/commission/why-bring/divider.svg')}
                        alt=""
                      />
                    </li>
                  )}
                  <li className="why-bring-item">
                    <img
                      loading="lazy"
                      decoding="async"
                      src={assetUrl(BENEFIT_ICONS[idx])}
                      alt=""
                      width={24}
                      height={24}
                    />
                    <div>
                      <strong>{title}</strong>
                      <p>{desc}</p>
                    </div>
                  </li>
                </React.Fragment>
              ))}
            </ul>

            <div className="why-bring-footer">
              <p>{copy.why.footer}</p>
              <button
                type="button"
                onClick={() => {
                  setWhyOpen(false);
                  onGetStarted();
                }}
              >
                {copy.common.getStarted}
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
