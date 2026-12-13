import React, { useEffect, useMemo, useRef, useState } from 'react';
import { assetUrl, optimizedAvifUrl } from '../data/assets';
import { LocaleCode, SellingCopy } from '../data/i18n';
import { SHOWCASE_SELLERS } from '../data/sellers';
import { ProfileShowcase } from './ProfileShowcase';

interface FutureSectionProps {
  locale: LocaleCode;
  copy: SellingCopy;
  onGetStarted: () => void;
}

const FACE_ORDER = [
  'ai-automation',
  'photographer',
  'sound-composer',
  'graphic-designer',
  'video-editor',
  'web-developer',
];

function formatMoneyShort(n: number, atLeast?: boolean): string {
  const base = n >= 1_000_000 ? `฿${n / 1_000_000}M` : `฿${Math.round(n / 1000)}K`;
  return atLeast ? `${base}+` : base;
}

export const FutureSection: React.FC<FutureSectionProps> = ({
  locale,
  copy,
  onGetStarted,
}) => {
  const sectionRef = useRef<HTMLElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const closeTimerRef = useRef<number>(0);

  const [isVisible, setIsVisible] = useState(false);
  const [isShrinking, setIsShrinking] = useState(false);
  const [facesActive, setFacesActive] = useState(true);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [previewPos, setPreviewPos] = useState({ left: 0, top: 0, width: 320 });
  const [avatarTick, setAvatarTick] = useState(0);
  const [avatarAnimating, setAvatarAnimating] = useState(false);

  const faceProfiles = useMemo(
    () =>
      FACE_ORDER.map((id) => {
        const s = SHOWCASE_SELLERS.find((p) => p.id === id) ?? SHOWCASE_SELLERS[0];
        const [city, ...rest] = s.location.split(',');
        const gallery = s.posts
          .slice(0, 3)
          .map((p) => (p.kind === 'photo' ? p.src : p.cover));
        return {
          id: s.id,
          face: s.avatar,
          name: s.name,
          city: city.trim(),
          hasCountry: rest.length > 0,
          gallery,
          description: s.bio,
          stats: s.stats,
          tags: s.tags.slice(0, 3),
        };
      }),
    []
  );

  const communityAvatars = useMemo(() => SHOWCASE_SELLERS.map((s) => s.avatar), []);

  // Scroll shrink & visibility
  useEffect(() => {
    let raf = 0;
    let currentShrink = 0;

    const update = () => {
      raf = 0;
      const heroTrack = document.querySelector('.hero-track');
      if (heroTrack) {
        const rect = heroTrack.getBoundingClientRect();
        const span = Math.max(1, rect.height - window.innerHeight);
        const passed = Math.min(span, Math.max(0, -rect.top));
        setIsVisible(passed / span >= 0.72);
      } else {
        setIsVisible(true);
      }

      const card = cardRef.current;
      const sec = sectionRef.current;
      if (card && sec) {
        const rect = card.getBoundingClientRect();
        const vh = window.innerHeight;
        const startY = vh * 0.85;
        const endY = vh * 0.35;
        const raw =
          rect.bottom >= startY ? 0 : rect.bottom <= endY ? 1 : (startY - rect.bottom) / (startY - endY);
        const eased = raw * raw * (3 - 2 * raw);
        currentShrink += (eased - currentShrink) * 0.22;
        if (Math.abs(eased - currentShrink) < 0.0008) currentShrink = eased;
        sec.style.setProperty('--future-shrink', String(currentShrink));
        setIsShrinking(raw > 0.04);
        if (Math.abs(eased - currentShrink) >= 0.0008) {
          raf = window.requestAnimationFrame(update);
        }
      }

      const painEl = document.querySelector('.pain');
      if (painEl) {
        const mq = window.matchMedia('(max-width: 860px)');
        const cardTop = card?.getBoundingClientRect().top ?? 1;
        painEl.classList.toggle('is-pain-dark', !mq.matches || cardTop <= 0.5);
      }
    };

    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  // Community avatar carousel rotation
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;
    let cancelled = false;
    let t1 = 0;
    let t2 = 0;

    const loop = () => {
      t1 = window.setTimeout(() => {
        if (cancelled) return;
        setAvatarAnimating(true);
        t2 = window.setTimeout(() => {
          if (cancelled) return;
          setAvatarTick((v) => (v + 1) % communityAvatars.length);
          setAvatarAnimating(false);
          loop();
        }, 220);
      }, 1200);
    };
    loop();
    return () => {
      cancelled = true;
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [communityAvatars.length]);

  const showPreview = (idx: number, el: HTMLElement) => {
    if (window.matchMedia('(max-width: 860px)').matches) return;
    window.clearTimeout(closeTimerRef.current);
    const rect = el.getBoundingClientRect();
    const w = Math.min(320, window.innerWidth - 24);
    const left = Math.max(12, Math.min(rect.left + rect.width / 2 - w / 2, window.innerWidth - w - 12));
    let top = rect.bottom + 12;
    if (top + 440 > window.innerHeight - 12) {
      top = Math.max(12, rect.top - 12 - 440);
    }
    setPreviewPos({ left, top, width: w });
    setHoveredIdx(idx);
    setFacesActive(true);
  };

  const hidePreview = () => {
    window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => {
      setHoveredIdx(null);
    }, 140);
  };

  const word = copy.people.titleWord;
  const oIndex = word.indexOf('o');
  const standaloneO = oIndex === -1;
  const wordBefore = standaloneO ? word : word.slice(0, oIndex);
  const wordAfter = standaloneO ? '' : word.slice(oIndex + 1);
  const activePreview = hoveredIdx !== null ? faceProfiles[hoveredIdx] : null;

  const getCarouselAvatar = (offset: number) =>
    communityAvatars[(avatarTick + offset) % communityAvatars.length];

  return (
    <section
      ref={sectionRef}
      id="people"
      className={`start-selling-future ${isVisible ? 'is-visible' : ''} ${
        isShrinking ? 'is-future-shrinking' : ''
      }`}
      aria-labelledby="future-heading"
      data-start-selling-scene="active"
      data-start-selling-render="active"
      style={{ '--future-shrink': 0 } as React.CSSProperties}
    >
      <div ref={cardRef} className="start-selling-future-card">
        <div className="start-selling-future-header">
          <div className="start-selling-future-header-copy">
            <h2 ref={headingRef} id="future-heading" className="start-selling-future-title">
              <span className="start-selling-future-title-lead">{copy.people.titleLead}</span>{' '}
              <span className="start-selling-future-title-words">
                {wordBefore}
                <span
                  className={`start-selling-future-people-o ${
                    standaloneO ? 'is-standalone' : ''
                  } is-stack is-expanded`}
                >
                  <span className="start-selling-future-people-o-stage">
                    <img
                      loading="lazy"
                      decoding="async"
                      className="start-selling-future-people-o-vector"
                      src={assetUrl('/selling/people-wordmark/o.svg')}
                      alt=""
                      width={26}
                      height={26}
                      draggable={false}
                      aria-hidden="true"
                    />
                    <span className="start-selling-future-people-o-stack">
                      {faceProfiles.map((fp, idx) => (
                        <button
                          key={fp.id}
                          type="button"
                          className={`start-selling-future-people-o-face ${
                            hoveredIdx === idx ? 'is-hovered' : ''
                          }`}
                          style={{ '--o-face': idx } as React.CSSProperties}
                          aria-label={fp.name}
                          aria-expanded={hoveredIdx === idx}
                          disabled={!facesActive}
                          onMouseEnter={(e) => showPreview(idx, e.currentTarget)}
                          onFocus={(e) => showPreview(idx, e.currentTarget)}
                          onClick={(e) => showPreview(idx, e.currentTarget)}
                          onMouseLeave={hidePreview}
                          onBlur={hidePreview}
                        >
                          <img
                            loading="lazy"
                            decoding="async"
                            src={assetUrl(fp.face)}
                            alt=""
                            draggable={false}
                          />
                        </button>
                      ))}
                    </span>
                  </span>
                  {!standaloneO && <span className="start-selling-sr-only">o</span>}
                </span>
                {wordAfter}
              </span>
            </h2>
            <p className="start-selling-future-copy">
              <span>{copy.people.bodyLead}</span> {copy.people.bodyRest}
            </p>
          </div>
        </div>

        <div className="start-selling-future-showcase">
          <ProfileShowcase locale={locale} copy={copy} />
        </div>

        <div className="start-selling-future-community-pill">
          <div className="start-selling-future-community-proof">
            <div className="start-selling-avatars is-carousel" aria-hidden="true">
              {avatarAnimating ? (
                <>
                  <img className="is-exit" src={assetUrl(getCarouselAvatar(0))} alt="" />
                  <img src={assetUrl(getCarouselAvatar(1))} alt="" />
                  <img src={assetUrl(getCarouselAvatar(2))} alt="" />
                  <img src={assetUrl(getCarouselAvatar(3))} alt="" />
                  <img className="is-enter" src={assetUrl(getCarouselAvatar(4))} alt="" />
                </>
              ) : (
                [0, 1, 2, 3].map((off) => (
                  <img key={off} src={assetUrl(getCarouselAvatar(off))} alt="" />
                ))
              )}
            </div>
            <span>{copy.people.communityText}</span>
          </div>
          <button type="button" onClick={onGetStarted}>
            {copy.common.getStarted}
          </button>
        </div>
      </div>

      {/* Floating Seller Preview Tooltip on Hover */}
      {activePreview && (
        <div
          className="start-selling-people-o-preview"
          role="tooltip"
          style={{
            position: 'fixed',
            left: previewPos.left,
            top: previewPos.top,
            width: previewPos.width,
            zIndex: 60,
          }}
          onMouseEnter={() => window.clearTimeout(closeTimerRef.current)}
          onMouseLeave={hidePreview}
        >
          <article className="start-selling-preview-seller-card">
            <div className="start-selling-preview-seller-hero">
              <div className="start-selling-preview-seller-hero-strip">
                {activePreview.gallery.map((gSrc) => {
                  const avif = optimizedAvifUrl(gSrc);
                  return (
                    <div key={gSrc} className="start-selling-preview-seller-hero-tile">
                      <picture>
                        {avif && <source type="image/avif" srcSet={avif} />}
                        <img
                          loading="lazy"
                          decoding="async"
                          src={assetUrl(gSrc)}
                          alt=""
                          draggable={false}
                        />
                      </picture>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="start-selling-preview-seller-content">
              <span className="start-selling-preview-seller-avatar">
                <img
                  loading="lazy"
                  decoding="async"
                  src={assetUrl(activePreview.face)}
                  alt=""
                  draggable={false}
                />
              </span>
              <div className="start-selling-preview-seller-identity">
                <strong>{activePreview.name}</strong>
                <p>
                  {activePreview.city}
                  {activePreview.hasCountry ? `, ${copy.people.country}` : ''}
                </p>
              </div>
              <dl>
                <div>
                  <dt>{copy.common.earned}</dt>
                  <dd>
                    {formatMoneyShort(activePreview.stats.earned, activePreview.stats.earnedAtLeast)}
                  </dd>
                </div>
                <div>
                  <dt>{copy.common.orders}</dt>
                  <dd>{activePreview.stats.orders}</dd>
                </div>
                <div>
                  <dt>{copy.common.rating}</dt>
                  <dd>★{activePreview.stats.rating.toFixed(1)}</dd>
                </div>
              </dl>
              <button
                className="start-selling-preview-seller-message"
                type="button"
                onClick={onGetStarted}
              >
                {copy.people.message}
              </button>
              <p className="start-selling-preview-seller-bio">{activePreview.description}</p>
              <ul className="start-selling-preview-seller-tags">
                {activePreview.tags.map((tag) => (
                  <li key={tag}>{tag}</li>
                ))}
              </ul>
            </div>
          </article>
        </div>
      )}
    </section>
  );
};
