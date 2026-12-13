import React, { useEffect, useMemo, useRef, useState } from 'react';
import { assetUrl, optimizedAvifUrl } from '../data/assets';
import { SellingCopy } from '../data/i18n';

interface PlatformSectionProps {
  copy: SellingCopy;
}

const AGENT_SERVICE_ASSETS = [
  [
    { thumb: '/selling/media/post-5.jpg', rating: 4.9, reviewCount: 28, price: '$12,000' },
    { thumb: '/samples/docs/lawyer/lawyer-consult-cover.png', rating: 4.8, reviewCount: 16, price: '$7,500' },
  ],
  [
    { thumb: '/selling/media/post-1.png', rating: 4.9, reviewCount: 41, price: '$8,500' },
    { thumb: '/selling/media/post-2.png', rating: 4.8, reviewCount: 33, price: '$5,500' },
  ],
  [
    { thumb: '/selling/platform/service-thumb-bot.jpg', rating: 4.9, reviewCount: 54, price: '$15,000' },
    { thumb: '/selling/platform/service-thumb-main.jpg', rating: 4.8, reviewCount: 37, price: '$11,000' },
  ],
  [
    { thumb: '/selling/media/post-3.png', rating: 5.0, reviewCount: 46, price: '$4,900' },
    { thumb: '/selling/media/cover-cafe.jpg', rating: 4.9, reviewCount: 31, price: '$7,200' },
  ],
];

const CRED_AVATARS = [
  { avatar: '/selling/media/avatar-alt-2.jpg', name: 'Hannah Kim' },
  { avatar: '/selling/media/avatar-cat.png', name: 'Elena Rossi' },
  { avatar: '/selling/sellers/reviewers/r5.jpg', name: 'Maya Chen' },
  { avatar: '/selling/commission/client-avatar-3.png', name: 'Liam Brooks' },
];

export const PlatformSection: React.FC<PlatformSectionProps> = ({ copy }) => {
  const sectionRef = useRef<HTMLElement>(null);
  const docRowRef = useRef<HTMLElement>(null);
  const agentsRowRef = useRef<HTMLElement>(null);
  const secureRowRef = useRef<HTMLElement>(null);
  const invoiceRowRef = useRef<HTMLElement>(null);

  const [credEntered, setCredEntered] = useState(false);
  const [securePlayed, setSecurePlayed] = useState(false);
  const [invoicePlayed, setInvoicePlayed] = useState(false);
  const [statProgress, setStatProgress] = useState(0);

  // Agents typing animation state
  const [typedQuery, setTypedQuery] = useState('');
  const [topicIdx, setTopicIdx] = useState(0);
  const [listActive, setListActive] = useState(true);

  // Scroll shrink for platform bottom
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const sec = sectionRef.current;
      if (!sec) return;
      const rect = sec.getBoundingClientRect();
      const vh = window.innerHeight;
      const startY = vh * 0.9;
      const endY = vh * 0.3;
      const shrink =
        rect.bottom >= startY ? 0 : rect.bottom <= endY ? 1 : (startY - rect.bottom) / (startY - endY);
      sec.style.setProperty('--platform-shrink', String(shrink));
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

  // Credibility stats count-up when visible
  useEffect(() => {
    const el = docRowRef.current;
    if (!el) return;
    let raf = 0;
    let started = false;

    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting && !started) {
          started = true;
          setCredEntered(true);
          const t0 = performance.now();
          const dur = 1400;
          const step = (now: number) => {
            const p = Math.min(1, (now - t0) / dur);
            const eased = 1 - (1 - p) ** 3;
            setStatProgress(eased);
            if (p < 1) raf = window.requestAnimationFrame(step);
          };
          raf = window.requestAnimationFrame(step);
        }
      },
      { threshold: 0.25 }
    );
    obs.observe(el);

    const obs2 = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          if (entry.target === secureRowRef.current) setSecurePlayed(true);
          if (entry.target === invoiceRowRef.current) setInvoicePlayed(true);
        }
      },
      { threshold: 0.25 }
    );
    if (secureRowRef.current) obs2.observe(secureRowRef.current);
    if (invoiceRowRef.current) obs2.observe(invoiceRowRef.current);

    return () => {
      obs.disconnect();
      obs2.disconnect();
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, []);

  // AI Discovery typewriter loop
  useEffect(() => {
    let cancelled = false;
    const timers: number[] = [];
    const sleep = (ms: number) =>
      new Promise<boolean>((resolve) => {
        const id = window.setTimeout(() => resolve(!cancelled), ms);
        timers.push(id);
      });

    const topics = copy.agents.topics;

    const runLoop = async () => {
      let idx = 0;
      while (!cancelled) {
        const query = topics[idx]?.[0] ?? '';
        setTopicIdx(idx);
        setListActive(true);
        for (let c = 1; c <= query.length; c++) {
          setTypedQuery(query.slice(0, c));
          if (!(await sleep(34))) return;
        }
        if (!(await sleep(2400))) return;
        setListActive(false);
        for (let c = query.length - 1; c >= 0; c--) {
          setTypedQuery(query.slice(0, c));
          if (!(await sleep(16))) return;
        }
        if (!(await sleep(220))) return;
        idx = (idx + 1) % topics.length;
      }
    };

    runLoop();
    return () => {
      cancelled = true;
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [copy.agents.topics]);

  const currentTopic = copy.agents.topics[topicIdx] ?? copy.agents.topics[0];
  const currentAssets = AGENT_SERVICE_ASSETS[topicIdx] ?? AGENT_SERVICE_ASSETS[0];

  const orders = useMemo(
    () => [
      {
        id: 'northline',
        name: 'Northline Studio',
        meta: copy.invoice.metas[0],
        price: '$34,000',
        payLabel: copy.invoice.held,
        payTone: 'held',
        workLabel: copy.invoice.new,
        workTone: 'new',
      },
      {
        id: 'elena',
        name: 'Elena Rossi',
        meta: copy.invoice.metas[1],
        price: '$18,000',
        payLabel: copy.invoice.paid,
        payTone: 'paid',
        workLabel: copy.invoice.inProgress,
        workTone: 'progress',
      },
      {
        id: 'maya',
        name: 'Maya Chen',
        meta: copy.invoice.metas[2],
        price: '$9,500',
        payLabel: copy.invoice.unpaid,
        payTone: 'unpaid',
        workLabel: copy.invoice.new,
        workTone: 'new',
      },
      {
        id: 'harbor',
        name: 'Harbor Coffee Co.',
        meta: copy.invoice.metas[3],
        price: '$18,000',
        payLabel: copy.invoice.paid,
        payTone: 'paid',
        workLabel: copy.invoice.delivered,
        workTone: 'delivered',
      },
    ],
    [copy.invoice]
  );

  const earnedVal = Math.round(221 * statProgress);
  const ordersVal = Math.round(40 * statProgress);
  const rehiresVal = Math.round(5 * statProgress);
  const reviewsVal = Math.round(44 * statProgress);

  return (
    <section
      ref={sectionRef}
      className="start-selling-platform is-platform-shrink-track is-visible"
      aria-labelledby="built-heading"
      data-start-selling-scene="active"
      style={{ '--platform-shrink': 0 } as React.CSSProperties}
    >
      <div className="start-selling-platform-card">
        <div className="start-selling-platform-layout">
          <div className="start-selling-platform-mission">
            <div className="start-selling-platform-mission-header">
              <div className="start-selling-platform-mission-copy">
                <p id="built-heading" className="start-selling-platform-mission-title">
                  {copy.platform.heading}
                </p>
              </div>
            </div>

            <div className="start-selling-platform-rows">
              {/* Row 1: Document Portfolio & Reviews */}
              <article
                ref={docRowRef}
                className="start-selling-platform-row is-copy-center is-document"
              >
                <div className="start-selling-platform-stage is-mesh-bg is-secure-mesh">
                  <div className="start-selling-platform-stage-grain" aria-hidden="true" />
                  <div className="start-selling-platform-stage-visual">
                    <div className="start-selling-platform-stage-artboard">
                      <div
                        className={`start-selling-platform-profile ${
                          credEntered ? 'is-enter' : ''
                        }`}
                        aria-hidden="true"
                      >
                        <div className="start-selling-platform-profile-phone">
                          <div className="start-selling-platform-profile-head">
                            <div className="start-selling-platform-profile-id">
                              <img
                                loading="lazy"
                                decoding="async"
                                className="start-selling-platform-profile-avatar"
                                src={assetUrl('/selling/media/avatar-cat.png')}
                                alt=""
                                width={57}
                                height={57}
                              />
                              <div>
                                <p className="is-name">boldddd</p>
                                <p className="is-handle">
                                  @bolddddd <span>· {copy.profileVisual.followers}</span>
                                </p>
                              </div>
                            </div>
                            <p className="is-bio">{copy.profileVisual.bio}</p>
                            <p className="is-loc">
                              <svg viewBox="0 0 24 24" aria-hidden="true">
                                <path d="M12 21s6-5.25 6-11a6 6 0 1 0-12 0c0 5.75 6 11 6 11Z" />
                                <circle cx="12" cy="10" r="2.25" />
                              </svg>{' '}
                              {copy.profileVisual.location}
                            </p>
                          </div>

                          <div className="start-selling-platform-profile-stats">
                            <div>
                              <strong>฿{earnedVal}K</strong> <span>{copy.common.earned}</span>
                            </div>
                            <span className="is-rule" />
                            <div>
                              <strong>{ordersVal}</strong> <span>{copy.common.orders}</span>
                            </div>
                            <span className="is-rule" />
                            <div>
                              <strong>{rehiresVal}</strong> <span>{copy.common.rehires}</span>
                            </div>
                            <span className="is-rule" />
                            <div>
                              <strong>
                                <svg viewBox="0 0 24 24" aria-hidden="true">
                                  <path d="m12 2.8 2.8 5.68 6.27.91-4.53 4.42 1.07 6.24L12 17.1l-5.61 2.95 1.07-6.24-4.53-4.42 6.27-.91L12 2.8Z" />
                                </svg>{' '}
                                {reviewsVal}
                              </strong>{' '}
                              <span>{copy.common.rating}</span>
                            </div>
                          </div>

                          <div className="start-selling-platform-profile-masonry">
                            <div className="start-selling-platform-profile-col">
                              <div className="start-selling-platform-profile-tile is-short">
                                <img
                                  loading="lazy"
                                  decoding="async"
                                  src={assetUrl('/selling/media/post-2.png')}
                                  alt=""
                                />
                                <span className="is-price">฿6,500</span>
                              </div>
                              <div className="start-selling-platform-profile-tile is-mid">
                                <img
                                  loading="lazy"
                                  decoding="async"
                                  src={assetUrl('/selling/media/service-kitchen.png')}
                                  alt=""
                                />
                                <span className="is-price">฿8,900</span>
                              </div>
                            </div>
                            <div className="start-selling-platform-profile-col">
                              <div className="start-selling-platform-profile-tile is-tall">
                                <img
                                  loading="lazy"
                                  decoding="async"
                                  src={assetUrl('/selling/media/post-3.png')}
                                  alt=""
                                />
                                <span className="is-price">฿6,500</span>
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="start-selling-platform-profile-reviews">
                          <div className="start-selling-platform-profile-reviews-track">
                            {[0, 1].map((dup) => (
                              <div key={dup} className="start-selling-platform-cred-set">
                                {CRED_AVATARS.map((author, idx) => (
                                  <div
                                    key={`${dup}-${author.name}`}
                                    className="start-selling-platform-cred-card"
                                    style={{ '--cred-enter-delay': `${idx * 70}ms` } as React.CSSProperties}
                                  >
                                    <div className="start-selling-platform-cred-rating">
                                      <img
                                        loading="lazy"
                                        decoding="async"
                                        src={assetUrl('/selling/platform/features/credibility/star.svg')}
                                        alt=""
                                        width={16}
                                        height={16}
                                      />
                                      <span>5.0</span>
                                    </div>
                                    <div className="start-selling-platform-cred-body">
                                      <p className="start-selling-platform-cred-quote">
                                        {copy.profileVisual.quotes[idx]}
                                      </p>
                                      <div className="start-selling-platform-cred-author">
                                        <img
                                          loading="lazy"
                                          decoding="async"
                                          src={assetUrl(author.avatar)}
                                          alt=""
                                          width={40}
                                          height={40}
                                        />
                                        <span>{author.name}</span>
                                      </div>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="start-selling-platform-row-copy">
                  <div className="start-selling-platform-row-intro">
                    <h3 className="start-selling-platform-row-title">
                      <span className="start-selling-platform-row-title-doc">
                        {copy.platform.documentLead}
                      </span>{' '}
                      <span className="start-selling-platform-row-title-rest">
                        {copy.platform.documentRest}
                      </span>
                    </h3>
                  </div>
                </div>
              </article>

              {/* Row 2: Get Discovered / AI Search */}
              <article
                ref={agentsRowRef}
                className="start-selling-platform-row is-copy-center is-flip is-discovered"
              >
                <div className="start-selling-platform-stage">
                  <picture className="start-selling-platform-stage-picture">
                    <source
                      srcSet={assetUrl('/selling/optimized/platform/service-bg.avif')}
                      type="image/avif"
                    />
                    <img
                      loading="lazy"
                      decoding="async"
                      className="start-selling-platform-stage-bg"
                      src={assetUrl('/selling/platform/service-bg.jpg')}
                      alt=""
                    />
                  </picture>
                  <div className="start-selling-platform-stage-visual">
                    <div className="start-selling-platform-stage-artboard">
                      <div className="start-selling-platform-agents" aria-hidden="true">
                        <div className="start-selling-platform-agents-ask">
                          <div className="start-selling-platform-agents-ask-hero">
                            <p className="start-selling-platform-agents-ask-title">
                              {copy.agents.title}
                            </p>
                            <div className="start-selling-platform-agents-ask-field">
                              <svg
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.5"
                                aria-hidden="true"
                              >
                                <circle cx="11" cy="11" r="6.5" />
                                <path d="m16 16 4 4" />
                              </svg>
                              <span>
                                {typedQuery}
                                <span
                                  className="typing-caret"
                                  style={{ background: '#171717', height: '1em' }}
                                />
                              </span>
                            </div>
                          </div>

                          <div
                            className={`start-selling-platform-agents-ask-list ${
                              listActive ? 'is-entered' : ''
                            }`}
                          >
                            {[1, 2].map((slot, idx) => {
                              const item = currentTopic[slot] as [string, string];
                              const meta = currentAssets[idx];
                              const avif = optimizedAvifUrl(meta.thumb);
                              return (
                                <div
                                  key={`${topicIdx}-${idx}`}
                                  className="start-selling-platform-agents-ask-service"
                                  style={{ '--ask-service-index': idx } as React.CSSProperties}
                                >
                                  <span className="start-selling-platform-agents-ask-service-thumb">
                                    <picture>
                                      {avif && <source type="image/avif" srcSet={avif} />}
                                      <img
                                        src={assetUrl(meta.thumb)}
                                        alt=""
                                        width={120}
                                        height={120}
                                        loading="lazy"
                                        decoding="async"
                                      />
                                    </picture>
                                  </span>
                                  <div className="start-selling-platform-agents-ask-service-body">
                                    <p className="is-title">{item[0]}</p>
                                    <p className="is-desc">{item[1]}</p>
                                    <p className="is-rating">
                                      <svg viewBox="0 0 24 24" aria-hidden="true">
                                        <path d="m12 2.8 2.8 5.68 6.27.91-4.53 4.42 1.07 6.24L12 17.1l-5.61 2.95 1.07-6.24-4.53-4.42 6.27-.91L12 2.8Z" />
                                      </svg>{' '}
                                      {meta.rating.toFixed(1)} ({meta.reviewCount})
                                    </p>
                                    <p className="is-price">
                                      {copy.agents.from} {meta.price}
                                    </p>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="start-selling-platform-row-copy">
                  <div className="start-selling-platform-row-intro">
                    <h3 className="start-selling-platform-row-title">
                      <span className="start-selling-platform-row-title-rest">
                        {copy.platform.discovered}
                      </span>{' '}
                      <span className="start-selling-platform-row-title-earn">
                        {copy.platform.earn}
                      </span>{' '}
                      <span className="start-selling-platform-row-title-rest">
                        {copy.platform.more}
                      </span>
                    </h3>
                  </div>
                </div>
              </article>

              {/* Row 3: Secure Worldwide Payment */}
              <article
                ref={secureRowRef}
                className="start-selling-platform-row is-copy-center is-payment"
              >
                <div className="start-selling-platform-stage is-mesh-bg">
                  <div className="start-selling-platform-stage-grain" aria-hidden="true" />
                  <div className="start-selling-platform-stage-visual">
                    <div className="start-selling-platform-stage-artboard">
                      <div
                        className={`start-selling-platform-secure is-network ${
                          securePlayed ? 'is-play' : ''
                        }`}
                        aria-hidden="true"
                      >
                        <img
                          loading="lazy"
                          decoding="async"
                          className="start-selling-platform-secure-network-rings"
                          src={assetUrl('/selling/platform/features/secure/network/hex-rings.svg')}
                          alt=""
                          width={542}
                          height={600}
                          draggable={false}
                        />

                        <span className="start-selling-platform-secure-network-dash is-left">
                          <svg
                            className="start-selling-platform-secure-network-dash-svg"
                            width={94}
                            height={3.2}
                            viewBox="0 0 94 3.2"
                            fill="none"
                            overflow="visible"
                            aria-hidden="true"
                          >
                            <defs>
                              <linearGradient
                                id="secure-network-dash-left"
                                gradientUnits="userSpaceOnUse"
                                x1="-200"
                                y1="0"
                                x2="-80"
                                y2="0"
                              >
                                <stop offset="0%" stopColor="#84b5ff" stopOpacity="0" />
                                <stop offset="20%" stopColor="#84b5ff" stopOpacity="1" />
                                <stop offset="40%" stopColor="#0569ff" stopOpacity="1" />
                                <stop offset="60%" stopColor="#ae8eff" stopOpacity="1" />
                                <stop offset="80%" stopColor="#ffcca5" stopOpacity="1" />
                                <stop offset="100%" stopColor="#ffcca5" stopOpacity="0" />
                              </linearGradient>
                            </defs>
                            <line
                              className={`start-selling-platform-secure-network-dash-highlight ${
                                securePlayed ? 'is-active' : ''
                              }`}
                              x1="1.6"
                              y1="1.6"
                              x2="92.4"
                              y2="1.6"
                              stroke="url(#secure-network-dash-left)"
                              strokeWidth="3.2"
                              strokeLinecap="round"
                            />
                          </svg>
                        </span>

                        <span className="start-selling-platform-secure-network-dash is-right">
                          <svg
                            className="start-selling-platform-secure-network-dash-svg"
                            width={94}
                            height={3.2}
                            viewBox="0 0 94 3.2"
                            fill="none"
                            overflow="visible"
                            aria-hidden="true"
                          >
                            <defs>
                              <linearGradient
                                id="secure-network-dash-right"
                                gradientUnits="userSpaceOnUse"
                                x1="200"
                                y1="0"
                                x2="320"
                                y2="0"
                              >
                                <stop offset="0%" stopColor="#84b5ff" stopOpacity="0" />
                                <stop offset="20%" stopColor="#84b5ff" stopOpacity="1" />
                                <stop offset="40%" stopColor="#0569ff" stopOpacity="1" />
                                <stop offset="60%" stopColor="#ae8eff" stopOpacity="1" />
                                <stop offset="80%" stopColor="#ffcca5" stopOpacity="1" />
                                <stop offset="100%" stopColor="#ffcca5" stopOpacity="0" />
                              </linearGradient>
                            </defs>
                            <line
                              className={`start-selling-platform-secure-network-dash-highlight ${
                                securePlayed ? 'is-active' : ''
                              }`}
                              x1="1.6"
                              y1="1.6"
                              x2="92.4"
                              y2="1.6"
                              stroke="url(#secure-network-dash-right)"
                              strokeWidth="3.2"
                              strokeLinecap="round"
                            />
                          </svg>
                        </span>

                        <img
                          loading="lazy"
                          decoding="async"
                          className="start-selling-platform-secure-network-face is-left"
                          src={assetUrl('/selling/platform/features/secure/network/portrait-left.png')}
                          alt=""
                          width={96}
                          height={96}
                          draggable={false}
                        />
                        <img
                          loading="lazy"
                          decoding="async"
                          className="start-selling-platform-secure-network-face is-right"
                          src={assetUrl('/selling/platform/features/secure/network/portrait-right.png')}
                          alt=""
                          width={96}
                          height={96}
                          draggable={false}
                        />

                        <div className="start-selling-platform-secure-network-shield">
                          <div className="start-selling-platform-secure-network-shield-art">
                            <span className="start-selling-platform-secure-network-shield-fill-wrap">
                              <img
                                loading="lazy"
                                decoding="async"
                                className="start-selling-platform-secure-network-shield-fill"
                                src={assetUrl('/selling/platform/features/secure/network/shield-fill.svg')}
                                alt=""
                                draggable={false}
                              />
                            </span>
                            <span className="start-selling-platform-secure-network-shield-border-wrap">
                              <span className="start-selling-platform-secure-network-shield-border-inset">
                                <img
                                  loading="lazy"
                                  decoding="async"
                                  className="start-selling-platform-secure-network-shield-border"
                                  src={assetUrl('/selling/platform/features/secure/network/shield-border.svg')}
                                  alt=""
                                  draggable={false}
                                />
                              </span>
                            </span>
                            <span className="start-selling-platform-secure-network-shield-sheen-wrap">
                              <span className="start-selling-platform-secure-network-shield-sheen-inset">
                                <img
                                  loading="lazy"
                                  decoding="async"
                                  className="start-selling-platform-secure-network-shield-sheen"
                                  src={assetUrl('/selling/platform/features/secure/network/shield-sheen.svg')}
                                  alt=""
                                  draggable={false}
                                />
                              </span>
                            </span>
                            <span className="start-selling-platform-secure-network-shield-logo">
                              <span className="start-selling-platform-secure-network-shield-logo-mark">
                                <svg viewBox="0 0 46.5455 42.1818" aria-hidden="true">
                                  <path d="M43.8855 30.0088L34.3705 22.68L34.5597 24.0972C34.6505 24.6738 34.6961 25.2567 34.696 25.8404C34.6949 26.3472 34.662 26.8535 34.5976 27.3562L41.6373 32.7827C42.2909 33.2467 42.7481 33.9383 42.9193 34.722C43.0905 35.5058 42.9634 36.3253 42.5629 37.0202C42.1624 37.715 41.5173 38.2353 40.7539 38.479C39.9905 38.7227 39.1637 38.6725 38.4354 38.338L27.8379 33.9498C29.2732 33.1407 30.4677 31.964 31.2991 30.5403C32.1304 29.1166 32.5687 27.4971 32.5689 25.8479C32.5671 25.2555 32.5114 24.6644 32.4024 24.0821L29.9877 5.89265C29.7754 4.26308 28.9782 2.76651 27.7448 1.68222C26.5115 0.597927 24.9262 0 23.2848 0C21.6435 0 20.0582 0.597927 18.8248 1.68222C17.5915 2.76651 16.7943 4.26308 16.582 5.89265L14.9999 17.8067L16.1278 16.9351C16.583 16.569 17.0664 16.2395 17.5736 15.9499C18.0044 15.702 18.4493 15.4793 18.9058 15.2829L20.0791 6.46866C20.1566 5.67219 20.5274 4.93309 21.1193 4.39535C21.7112 3.85761 22.4818 3.55972 23.2811 3.55972C24.0803 3.55972 24.8509 3.85761 25.4428 4.39535C26.0348 4.93309 26.4055 5.67219 26.483 6.46866L27.9969 17.837C26.3055 16.843 24.3435 16.4096 22.3913 16.5988C20.4391 16.788 18.5966 17.5901 17.127 18.8905L2.66153 30.0315C1.35427 31.0293 0.454957 32.4699 0.13187 34.0836C-0.191217 35.6973 0.0840602 37.3736 0.906199 38.7988C1.72834 40.224 3.04099 41.3004 4.59852 41.8266C6.15604 42.3528 7.8517 42.2927 9.36818 41.6576L20.4576 37.0723L19.1405 36.5267C18.6005 36.3125 18.0768 36.0592 17.5736 35.7688C17.141 35.52 16.7262 35.2415 16.3322 34.9351L8.11162 38.338C7.38328 38.6725 6.55649 38.7227 5.79308 38.479C5.02967 38.2353 4.38458 37.715 3.98408 37.0202C3.58357 36.3253 3.45649 35.5058 3.62768 34.722C3.79888 33.9383 4.25605 33.2467 4.90969 32.7827L13.9932 25.7797C13.9932 25.7797 13.9932 25.8252 13.9932 25.8479C13.9947 27.7456 14.5756 29.5974 15.658 31.1552C16.7403 32.713 18.2724 33.9023 20.0489 34.5637V34.5637L37.1939 41.6348C38.7098 42.2649 40.4028 42.3213 41.9571 41.7935C43.5113 41.2656 44.8207 40.1897 45.6409 38.7663C46.4611 37.3429 46.736 35.6693 46.4144 34.0579C46.0928 32.4465 45.1966 31.0073 43.893 30.0088H43.8855ZM17.513 25.8252C17.5145 24.6893 17.8523 23.5794 18.4837 22.6356C19.1151 21.6919 20.0117 20.9568 21.0603 20.5231C22.1089 20.0895 23.2623 19.9768 24.3748 20.1993C25.4873 20.4218 26.509 20.9695 27.3106 21.7733C28.1123 22.577 28.658 23.6006 28.8788 24.7148C29.0996 25.829 28.9855 26.9837 28.551 28.033C28.1165 29.0823 27.3811 29.979 26.4377 30.61C25.4943 31.2409 24.3853 31.5776 23.2508 31.5776C22.4967 31.5776 21.7499 31.4288 21.0533 31.1396C20.3567 30.8504 19.7238 30.4266 19.1909 29.8923C18.658 29.358 18.2355 28.7238 17.9476 28.026C17.6597 27.3281 17.512 26.5803 17.513 25.8252V25.8252Z" />
                                </svg>
                              </span>
                            </span>
                          </div>
                        </div>

                        <div className="start-selling-platform-secure-network-flags">
                          <span
                            className="start-selling-platform-secure-network-flag is-kr is-bordered"
                            style={{ width: 40, height: 40 }}
                          >
                            <span className="start-selling-platform-secure-network-kr-fill">
                              <img
                                loading="lazy"
                                decoding="async"
                                src={assetUrl('/selling/platform/features/secure/network/flag-kr-base.svg')}
                                alt=""
                                draggable={false}
                              />
                            </span>
                            <span className="start-selling-platform-secure-network-kr-arm is-a">
                              <span>
                                <img
                                  loading="lazy"
                                  decoding="async"
                                  src={assetUrl('/selling/platform/features/secure/network/flag-kr-trigram-a.svg')}
                                  alt=""
                                  draggable={false}
                                />
                              </span>
                            </span>
                            <span className="start-selling-platform-secure-network-kr-arm is-b">
                              <span>
                                <img
                                  loading="lazy"
                                  decoding="async"
                                  src={assetUrl('/selling/platform/features/secure/network/flag-kr-trigram-b.svg')}
                                  alt=""
                                  draggable={false}
                                />
                              </span>
                            </span>
                          </span>
                          <span
                            className="start-selling-platform-secure-network-flag is-us is-bordered"
                            style={{ width: 40, height: 40 }}
                          >
                            <img
                              loading="lazy"
                              decoding="async"
                              src={assetUrl('/selling/platform/features/secure/network/flag-us.svg')}
                              alt=""
                              draggable={false}
                            />
                          </span>
                          <span
                            className="start-selling-platform-secure-network-flag is-th"
                            style={{ width: 40, height: 40 }}
                          >
                            <img
                              loading="lazy"
                              decoding="async"
                              src={assetUrl('/selling/platform/features/secure/network/flag-th.svg')}
                              alt=""
                              draggable={false}
                            />
                          </span>
                          <span
                            className="start-selling-platform-secure-network-flag is-jp is-bordered"
                            style={{ width: 40, height: 40 }}
                          >
                            <img
                              loading="lazy"
                              decoding="async"
                              src={assetUrl('/selling/platform/features/secure/network/flag-jp.svg')}
                              alt=""
                              draggable={false}
                            />
                          </span>
                          <span
                            className="start-selling-platform-secure-network-flag is-eu is-bordered"
                            style={{ width: 40, height: 40 }}
                          >
                            <img
                              loading="lazy"
                              decoding="async"
                              src={assetUrl('/selling/platform/features/secure/network/flag-eu.svg')}
                              alt=""
                              draggable={false}
                            />
                          </span>
                          <span
                            className="start-selling-platform-secure-network-flag is-uk is-bordered"
                            style={{ width: 40, height: 40 }}
                          >
                            <img
                              loading="lazy"
                              decoding="async"
                              src={assetUrl('/selling/platform/features/secure/network/flag-uk.svg')}
                              alt=""
                              draggable={false}
                            />
                            <img
                              loading="lazy"
                              decoding="async"
                              src={assetUrl('/selling/platform/features/secure/network/flag-uk-2.svg')}
                              alt=""
                              draggable={false}
                            />
                            <img
                              loading="lazy"
                              decoding="async"
                              src={assetUrl('/selling/platform/features/secure/network/flag-uk-3.svg')}
                              alt=""
                              draggable={false}
                            />
                            <img
                              loading="lazy"
                              decoding="async"
                              src={assetUrl('/selling/platform/features/secure/network/flag-uk-4.svg')}
                              alt=""
                              draggable={false}
                            />
                            <img
                              loading="lazy"
                              decoding="async"
                              src={assetUrl('/selling/platform/features/secure/network/flag-uk-5.svg')}
                              alt=""
                              draggable={false}
                            />
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="start-selling-platform-row-copy">
                  <div className="start-selling-platform-row-intro">
                    <h3 className="start-selling-platform-row-title">
                      <span className="start-selling-platform-row-title-secure">
                        {copy.platform.secure}
                      </span>{' '}
                      <span className="start-selling-platform-row-title-rest">
                        {copy.platform.paymentWorldwide}
                      </span>
                    </h3>
                    <ul className="start-selling-platform-row-checks">
                      <li className="start-selling-platform-row-check">
                        <span className="start-selling-platform-row-check-icon" aria-hidden="true">
                          <svg viewBox="0 0 24 24">
                            <circle cx="12" cy="12" r="9" />
                            <path d="m8 12 2.5 2.5L16.5 9" />
                          </svg>
                        </span>{' '}
                        {copy.platform.paymentProtection}
                      </li>
                      <li className="start-selling-platform-row-check">
                        <span className="start-selling-platform-row-check-icon" aria-hidden="true">
                          <svg viewBox="0 0 24 24">
                            <circle cx="12" cy="12" r="9" />
                            <path d="m8 12 2.5 2.5L16.5 9" />
                          </svg>
                        </span>{' '}
                        {copy.platform.dailyWithdrawal}
                      </li>
                    </ul>
                  </div>
                </div>
              </article>

              {/* Row 4: Keep Every Order Organized */}
              <article
                ref={invoiceRowRef}
                className="start-selling-platform-row is-copy-center is-flip is-relationship is-invoice"
              >
                <div className="start-selling-platform-stage">
                  <picture className="start-selling-platform-stage-picture">
                    <img
                      loading="lazy"
                      decoding="async"
                      className="start-selling-platform-stage-bg is-quote"
                      src={assetUrl('/selling/platform/service-quote/bg.png')}
                      alt=""
                    />
                  </picture>
                  <div className="start-selling-platform-stage-visual">
                    <div className="start-selling-platform-stage-artboard">
                      <div className="start-selling-platform-invoice-f-slot" aria-hidden="true" />
                      <div className="start-selling-platform-invoice-i-slot">
                        <div
                          className={`start-selling-platform-invoice start-selling-platform-invoice-i ${
                            invoicePlayed ? 'is-play' : ''
                          }`}
                          aria-hidden="true"
                        >
                          <div className="start-selling-platform-invoice-sheet">
                            <ul className="start-selling-platform-invoice-i-list">
                              {orders.map((ord, idx) => (
                                <li
                                  key={ord.id}
                                  className="start-selling-platform-orders-card"
                                  style={{ '--orders-card-delay': `${idx * 140}ms` } as React.CSSProperties}
                                >
                                  <div className="start-selling-platform-orders-copy">
                                    <p className="is-name">{ord.name}</p>
                                    <p className="is-meta">{ord.meta}</p>
                                  </div>
                                  <div className="start-selling-platform-orders-aside">
                                    <p className="is-price">{ord.price}</p>
                                    <div className="start-selling-platform-orders-flags">
                                      <span
                                        className={`start-selling-platform-orders-dot is-${ord.payTone}`}
                                      />
                                      <span
                                        className={`start-selling-platform-orders-chip is-${ord.payTone}`}
                                      >
                                        {ord.payLabel}
                                      </span>
                                      <span
                                        className={`start-selling-platform-orders-chip is-${ord.workTone}`}
                                      >
                                        {ord.workLabel}
                                      </span>
                                    </div>
                                  </div>
                                </li>
                              ))}
                            </ul>
                          </div>

                          <div className="start-selling-platform-invoice-card-enter">
                            <div className="start-selling-platform-invoice-card">
                              <p className="is-kicker">{copy.invoice.quotation}</p>
                              <p className="is-valid">{copy.invoice.validUntil}</p>
                              <p className="is-amount">$12,000</p>
                              <p className="is-pack">{copy.invoice.service}</p>
                              <div className="start-selling-platform-invoice-stub-wrap">
                                <div className="start-selling-platform-invoice-stub">
                                  <span className="is-bar is-cap" />
                                  <span className="is-bar is-long" />
                                  <span className="is-bar is-mid" />
                                  <span className="is-bar is-mid" />
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="start-selling-platform-row-copy">
                  <div className="start-selling-platform-row-intro">
                    <h3 className="start-selling-platform-row-title">
                      <span className="start-selling-platform-row-title-i-copy">
                        <span className="start-selling-platform-row-title-rest">
                          {copy.platform.keepOrders}
                        </span>{' '}
                        <span className="start-selling-platform-row-title-organized">
                          {copy.platform.organized}
                        </span>
                      </span>
                    </h3>
                  </div>
                </div>
              </article>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
