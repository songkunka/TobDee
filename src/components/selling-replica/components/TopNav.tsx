import React, { useEffect, useRef, useState } from 'react';
import { assetUrl } from '../data/assets';
import { MORPH_COLUMNS } from '../data/hero';
import { LocaleCode, SellingCopy } from '../data/i18n';
import { ChevronDownIcon, FastworkWordmark, GlobeIcon } from './Icons';

interface TopNavProps {
  locale: LocaleCode;
  copy: SellingCopy;
  onLocaleChange: (loc: LocaleCode) => void;
  onGetStarted: () => void;
}

const LIGHT_SECTIONS = [
  '.commission-card',
  '.start-selling-future-card',
  '.hero',
  '.start-selling-app-band',
];
const DARK_SECTIONS = ['.pain', '.start-selling-platform-card', '.start-selling-platform'];

const LOCALE_OPTIONS: { code: LocaleCode; label: string }[] = [
  { code: 'th', label: 'ไทย' },
  { code: 'en', label: 'English' },
  { code: 'id', label: 'Bahasa Indonesia' },
];

export const TopNav: React.FC<TopNavProps> = ({
  locale,
  copy,
  onLocaleChange,
  onGetStarted,
}) => {
  const navRef = useRef<HTMLElement>(null);
  const langWrapRef = useRef<HTMLDivElement>(null);

  const [isHeroPill, setIsHeroPill] = useState(true);
  const [heroChromeReady, setHeroChromeReady] = useState(false);
  const [isOnDark, setIsOnDark] = useState(false);
  const [isProfileStickyHidden, setIsProfileStickyHidden] = useState(false);
  const [localeOpen, setLocaleOpen] = useState(false);
  const [morph, setMorph] = useState(0);

  const morphRef = useRef(0);
  const morphTargetRef = useRef(0);
  const morphActiveRef = useRef(false);
  const lockScrollYRef = useRef(0);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 600px)');
    let timer = 0;
    const ready = () => setHeroChromeReady(true);
    if (mq.matches) {
      ready();
    } else {
      timer = window.setTimeout(ready, 1140);
    }
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (langWrapRef.current && !langWrapRef.current.contains(e.target as Node)) {
        setLocaleOpen(false);
      }
    };
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, []);

  useEffect(() => {
    let raf = 0;

    const checkDarkBehind = (): boolean => {
      const nav = navRef.current;
      if (!nav) return false;
      const rect = nav.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + Math.min(rect.height, 64) / 2;
      const els = document.elementsFromPoint(x, y);
      const hit = els.find((el) => !nav.contains(el));
      if (!hit) return false;
      if (LIGHT_SECTIONS.some((sel) => hit.closest(sel))) return false;
      return Boolean(DARK_SECTIONS.some((sel) => hit.closest(sel)) || hit.closest('.commission.shrinking'));
    };

    const checkProfileSticky = (): boolean => {
      const sticky = document.querySelector('.start-selling-profile-sticky');
      if (!sticky) return false;
      const style = window.getComputedStyle(sticky);
      if (style.position !== 'sticky') return false;
      const parent = sticky.closest('#profile-showcase, .start-selling-profile');
      if (!parent) return false;
      const topVal = Number.parseFloat(style.top);
      const sRect = sticky.getBoundingClientRect();
      const pRect = parent.getBoundingClientRect();
      return Number.isFinite(topVal) && sRect.top <= topVal + 1 && pRect.bottom > sRect.bottom + 1;
    };

    const updateAppBandFade = (val: number) => {
      const band = document.querySelector('.start-selling-app-band') as HTMLElement | null;
      if (!band) return;
      const fade = Math.max(0, Math.min(1, 1 - val * 1.4));
      band.style.setProperty('--morph-fade', String(fade));
      band.style.pointerEvents = fade < 0.05 ? 'none' : '';
    };

    const syncScroll = () => {
      raf = 0;
      const heroTrack = document.querySelector('.hero-track');
      let heroDone = true;
      if (heroTrack) {
        const rect = heroTrack.getBoundingClientRect();
        const span = Math.max(1, rect.height - window.innerHeight);
        const passed = Math.min(span, Math.max(0, -rect.top));
        heroDone = passed / span >= 0.72;
      }
      setIsHeroPill(!heroDone);
      setIsOnDark(checkDarkBehind());
      setIsProfileStickyHidden(checkProfileSticky());

      if (morphRef.current > 0.001 && window.scrollY !== lockScrollYRef.current) {
        window.scrollTo({ top: lockScrollYRef.current, behavior: 'instant' as ScrollBehavior });
      }
    };

    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(syncScroll);
    };

    // Morph animation loop for closing panel
    let morphRaf = 0;
    const animateMorph = () => {
      const cur = morphRef.current;
      const tgt = morphTargetRef.current;
      const next = cur + (tgt - cur) * 0.16;
      const done = Math.abs(tgt - next) < 0.004;
      const val = done ? tgt : next;
      morphRef.current = val;
      setMorph(val);
      updateAppBandFade(val);
      if (!done) {
        morphRaf = window.requestAnimationFrame(animateMorph);
      } else {
        morphRaf = 0;
        if (val <= 0.001) {
          morphActiveRef.current = false;
        }
      }
    };

    const setMorphGoal = (goal: number) => {
      const clamped = Math.max(0, Math.min(1, goal));
      if (morphTargetRef.current === clamped && morphRaf) return;
      if (clamped > 0 && morphRef.current <= 0.001) {
        lockScrollYRef.current = window.scrollY;
      }
      morphTargetRef.current = clamped;
      morphActiveRef.current = clamped > 0 || morphRef.current > 0.001;
      if (!morphRaf) {
        morphRaf = window.requestAnimationFrame(animateMorph);
      }
    };

    const isAtBottom = (): boolean => {
      const band = document.querySelector('.start-selling-app-band');
      if (!band) return false;
      const rect = band.getBoundingClientRect();
      const vh = window.visualViewport?.height ?? window.innerHeight;
      return rect.height > 0 && rect.bottom <= vh + 8;
    };

    const onWheel = (e: WheelEvent) => {
      if (morphActiveRef.current || (e.deltaY > 0 && isAtBottom())) {
        if (morphRef.current <= 0.001) {
          lockScrollYRef.current = window.scrollY;
        }
        e.preventDefault();
        if (e.deltaY > 12) {
          setMorphGoal(1);
        } else if (e.deltaY < -12) {
          setMorphGoal(0);
        }
      }
    };

    let touchStartY = 0;
    const onTouchStart = (e: TouchEvent) => {
      touchStartY = e.touches[0]?.clientY ?? 0;
    };
    const onTouchMove = (e: TouchEvent) => {
      const y = e.touches[0]?.clientY ?? touchStartY;
      const dy = touchStartY - y;
      if (morphActiveRef.current || (dy > 16 && isAtBottom())) {
        if (morphRef.current <= 0.001) {
          lockScrollYRef.current = window.scrollY;
        }
        e.preventDefault();
        if (dy > 16) setMorphGoal(1);
        else if (dy < -16) setMorphGoal(0);
      }
    };

    syncScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    window.addEventListener('wheel', onWheel, { passive: false, capture: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true, capture: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false, capture: true });

    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      if (morphRaf) window.cancelAnimationFrame(morphRaf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      window.removeEventListener('wheel', onWheel, true);
      window.removeEventListener('touchstart', onTouchStart, true);
      window.removeEventListener('touchmove', onTouchMove, true);
    };
  }, []);

  const isMorphing = morph > 0.001;
  const isExpanded = morph > 0.72;
  const navDark = isOnDark || morph > 0.2;
  const hideNavBtn = !isHeroPill && !(morph > 0.55);

  const navClasses = [
    'start-selling-top-nav',
    'fw-nav',
    isHeroPill && !isMorphing ? 'is-hero-pill' : '',
    heroChromeReady ? 'is-hero-chrome-ready' : '',
    isMorphing ? 'is-morphing' : '',
    isExpanded ? 'is-expanded' : '',
    navDark ? 'is-on-dark' : '',
    localeOpen ? 'is-locale-open' : '',
    isProfileStickyHidden && !isMorphing ? 'is-scroll-hidden is-profile-sticky-hidden' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <>
      <header
        ref={navRef}
        className={navClasses}
        aria-label={copy.header.primary}
        style={{ '--morph': String(morph) } as React.CSSProperties}
      >
        <div className="start-selling-top-nav-bar fw-nav">
          <a
            href="#top"
            className="start-selling-top-nav-logo fw-nav"
            aria-label={copy.header.home}
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          >
            <FastworkWordmark width="122px" />
          </a>

          <div className="start-selling-top-nav-actions fw-nav">
            <div
              ref={langWrapRef}
              className={`start-selling-language-switch-wrap fw-lang ${localeOpen ? 'is-open' : ''}`}
            >
              <button
                type="button"
                className="start-selling-language-switch fw-lang"
                aria-expanded={localeOpen}
                aria-label={`Language: ${locale.toUpperCase()}`}
                onClick={() => setLocaleOpen((v) => !v)}
              >
                <span className="start-selling-language-switch__icon fw-lang">
                  <GlobeIcon className="fw-lang" />
                </span>
                <span className="start-selling-language-switch__code fw-lang">
                  {locale.toUpperCase()}
                </span>
                <ChevronDownIcon className="start-selling-language-switch__chevron fw-lang" />
              </button>

              {localeOpen && (
                <div className="start-selling-language-switch-menu is-open fw-lang" role="menu">
                  {LOCALE_OPTIONS.map((opt) => (
                    <button
                      key={opt.code}
                      type="button"
                      role="menuitemradio"
                      aria-checked={locale === opt.code}
                      className="start-selling-language-switch-option fw-lang"
                      onClick={() => {
                        onLocaleChange(opt.code);
                        setLocaleOpen(false);
                      }}
                    >
                      <span className="start-selling-language-switch-option__check fw-lang">
                        {locale === opt.code && (
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M9.55 18.2 3.65 12.3l1.42-1.42 4.48 4.47 9.38-9.38 1.42 1.42-10.8 10.8Z" />
                          </svg>
                        )}
                      </span>
                      <span className="start-selling-language-switch-option__label fw-lang">
                        {opt.label}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              className="start-selling-top-nav-btn is-earn fw-nav"
              tabIndex={morph > 0.4 || (isHeroPill && !isMorphing) ? -1 : undefined}
              aria-hidden={!hideNavBtn ? undefined : undefined}
              onClick={onGetStarted}
            >
              {copy.common.getStarted}
            </button>
          </div>
        </div>

        {isMorphing && (
          <div
            className="start-selling-morph-panel"
            data-start-selling-scene={isMorphing ? 'active' : 'paused'}
            aria-hidden={morph < 0.35}
          >
            <div className="start-selling-morph-backdrop" aria-hidden="true">
              {MORPH_COLUMNS.map((col, idx) => (
                <div
                  key={idx}
                  className="start-selling-morph-col"
                  style={{ '--col-offset': col.offset } as React.CSSProperties}
                >
                  <div className="start-selling-morph-col-track">
                    {col.items.map(([src, h]) => (
                      <img
                        key={src}
                        src={assetUrl(src)}
                        alt=""
                        loading="eager"
                        decoding="async"
                        style={{ height: `${h}px` }}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <div className="start-selling-morph-veil" aria-hidden="true" />
            <div className="start-selling-morph-center">
              <p className="start-selling-morph-title">{copy.header.future}</p>
              <div className="start-selling-morph-cta-stack fw-nav">
                <button
                  type="button"
                  className="start-selling-morph-cta fw-nav"
                  tabIndex={morph < 0.55 ? -1 : undefined}
                  onClick={onGetStarted}
                >
                  {copy.common.getStarted}
                </button>
                <a
                  className="start-selling-morph-cta-secondary fw-nav"
                  href="https://inspire.fastwork.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  tabIndex={morph < 0.55 ? -1 : undefined}
                >
                  {copy.common.secondaryCta}
                </a>
              </div>
            </div>
            <footer className="start-selling-morph-footer">
              <p>{copy.header.operated}</p>
              <div className="start-selling-morph-footer-end">
                <p>{copy.header.copyright}</p>
                <span className="start-selling-morph-grad" aria-hidden="true" />
                <a
                  href="https://fastwork.com/legal/privacy-policy"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {copy.header.privacy}
                </a>
              </div>
            </footer>
          </div>
        )}
      </header>

      <div
        className={`start-selling-morph-scrim fw-nav ${isMorphing ? 'is-active' : ''}`}
        style={{ '--morph': String(morph) } as React.CSSProperties}
        aria-hidden="true"
      />
    </>
  );
};
