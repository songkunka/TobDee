import React, { useEffect, useMemo, useRef, useState } from 'react';
import { assetUrl, optimizedAvifUrl } from '../data/assets';
import { LocaleCode, SellingCopy } from '../data/i18n';
import { SellerPost, SellerProfile, SellerService, SHOWCASE_SELLERS } from '../data/sellers';
import { StarIcon } from './Icons';

interface ProfileShowcaseProps {
  locale: LocaleCode;
  copy: SellingCopy;
}

type FeedTab = 'posts' | 'services' | 'reviews' | 'about';

function formatMoney(n: number): string {
  if (n >= 1_000_000) {
    const m = n / 1_000_000;
    return `฿${Number.isInteger(m) ? m : m.toFixed(1)}M`;
  }
  if (n >= 1000) {
    return `฿${Math.round(n / 1000)}K`;
  }
  return `฿${n.toLocaleString('en-US')}`;
}

function formatFollowers(n: number, plus?: boolean): string {
  const str = n >= 1000 ? `${Math.round(n / 1000)}K` : String(n);
  return plus ? `${str}+` : str;
}

function formatDateMonth(ym: string, locale: LocaleCode): string {
  const [y, m] = ym.split('-');
  if (!y || !m) return ym;
  const d = new Date(Number(y), Number(m) - 1, 1);
  return d.toLocaleDateString(locale === 'th' ? 'th-TH' : locale === 'id' ? 'id-ID' : 'en-US', {
    month: 'short',
    year: 'numeric',
  });
}

function formatReviewDate(ymd: string, locale: LocaleCode): string {
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return ymd;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString(locale === 'th' ? 'th-TH' : locale === 'id' ? 'id-ID' : 'en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

const ServiceMeta: React.FC<{ service: SellerService; copy: SellingCopy }> = ({ service, copy }) => (
  <span className="meta fw-meta">
    <span className="price fw-meta">
      ฿{service.price.toLocaleString('en-US')}
      {service.priceUnit ? `/${service.priceUnit}` : ''}
    </span>
    <span aria-hidden="true">·</span>
    <span>{copy.feed.sold(service.sold)}</span>
    <span aria-hidden="true">·</span>
    <span className="rating fw-meta">
      <StarIcon size={14} color="#2b313b" />
      <span className="score fw-meta">{service.rating.toFixed(1)}</span>
      <span className="reviews fw-meta">({service.reviewCount})</span>
    </span>
  </span>
);

const PostTileCard: React.FC<{
  post: SellerPost;
  profile: SellerProfile;
  copy: SellingCopy;
}> = ({ post, profile, copy }) => {
  const [spinning, setSpinning] = useState(true);

  if (post.kind === 'article') {
    const coverAvif = optimizedAvifUrl(post.cover);
    const avatarAvif = optimizedAvifUrl(profile.avatar);
    return (
      <div className="tile fw-posts">
        <div className="card is-article fw-audio">
          <span className="cover fw-audio">
            <picture>
              {coverAvif && <source type="image/avif" srcSet={coverAvif} />}
              <img src={assetUrl(post.cover)} alt="" loading="lazy" decoding="async" draggable={false} />
            </picture>
          </span>
          <span className="byline fw-audio">
            <span className="avatar fw-audio">
              <picture>
                {avatarAvif && <source type="image/avif" srcSet={avatarAvif} />}
                <img src={assetUrl(profile.avatar)} alt="" loading="lazy" decoding="async" draggable={false} />
              </picture>
            </span>
            <span className="author fw-audio">{profile.name}</span>
            <span className="dot" aria-hidden="true">·</span>
            <span className="read fw-audio">
              <svg className="clock fw-audio" viewBox="0 0 16 16" aria-hidden="true">
                <circle cx="8" cy="8" r="6.25" />
                <path d="M8 4.5V8l2.5 1.5" />
              </svg>{' '}
              {copy.feed.readMinutes(post.readMinutes)}
            </span>
          </span>
          <span className="title fw-audio">{post.title}</span>
          <span className="excerpt fw-audio">{post.excerpt}</span>
        </div>
      </div>
    );
  }

  if (post.kind === 'audio') {
    return (
      <div className="tile fw-posts">
        <div
          className="card is-audio fw-audio"
          role="button"
          tabIndex={0}
          onClick={() => setSpinning((s) => !s)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setSpinning((s) => !s);
            }
          }}
        >
          <span className="vinyl fw-audio">
            <span className="vinyl fw-vinyl">
              <span className={`record fw-vinyl ${spinning ? 'spinning' : ''}`}>
                <span className="label fw-vinyl">
                  <img className="label-img fw-vinyl" src={assetUrl(post.cover)} alt="" />
                </span>
                <span className="hole fw-vinyl" />
              </span>
              <span className="gloss fw-vinyl" aria-hidden="true" />
            </span>
          </span>
          <span className="fade fw-audio" aria-hidden="true" />
          <span className="mute fw-audio" aria-hidden="true">
            <svg viewBox="0 0 24 24" className="fw-audio">
              <path d="M11 5 6.5 9H3v6h3.5L11 19V5Zm5.2 4.2 5.6 5.6m0-5.6-5.6 5.6" />
            </svg>
          </span>
        </div>
      </div>
    );
  }

  const avif = optimizedAvifUrl(post.src);
  return (
    <div className="tile fw-posts">
      <div
        className="card is-photo fw-audio"
        style={{ aspectRatio: post.ratio ? String(post.ratio) : undefined }}
      >
        <picture>
          {avif && <source type="image/avif" srcSet={avif} />}
          <img src={assetUrl(post.src)} alt="" loading="lazy" decoding="async" draggable={false} />
        </picture>
        {post.price && (
          <span className="price fw-audio">฿{post.price.toLocaleString('en-US')}</span>
        )}
        {post.video && (
          <span className="video fw-audio" aria-hidden="true">
            <svg viewBox="0 0 24 24" className="fw-audio">
              <path
                fillRule="evenodd"
                d="M6 0h12a6 6 0 0 1 6 6v12a6 6 0 0 1-6 6H6a6 6 0 0 1-6-6V6a6 6 0 0 1 6-6Zm3.5 7.2v9.6a.8.8 0 0 0 1.2.7l7.6-4.8a.8.8 0 0 0 0-1.4l-7.6-4.8a.8.8 0 0 0-1.2.7Z"
              />
            </svg>
          </span>
        )}
      </div>
    </div>
  );
};

export const ProfileShowcase: React.FC<ProfileShowcaseProps> = ({ locale, copy }) => {
  const sectionRef = useRef<HTMLElement>(null);
  const stickyRef = useRef<HTMLDivElement>(null);

  const [activeSellerIdx, setActiveSellerIdx] = useState(0);
  const [activeFeedTab, setActiveFeedTab] = useState<FeedTab>('posts');
  const [reviewFilter, setReviewFilter] = useState<string>('all');
  const [expandedReviews, setExpandedReviews] = useState<Record<string, boolean>>({});
  const [claimed, setClaimed] = useState<Record<string, boolean>>({});
  const [profileScale, setProfileScale] = useState(1);

  const profile = SHOWCASE_SELLERS[activeSellerIdx] ?? SHOWCASE_SELLERS[0];

  // Reset inner review filter when seller changes
  useEffect(() => {
    setReviewFilter('all');
    setExpandedReviews({});
  }, [profile.id]);

  // Responsive scale & scroll-driven tab switching
  useEffect(() => {
    let raf = 0;

    const update = () => {
      raf = 0;
      const vw = window.innerWidth;
      if (vw > 1030) {
        const avail = Math.min(1328, vw - 112);
        const railW = 240;
        const cardSpace = Math.max(600, avail - railW);
        const scale = Math.min(1.22, Math.max(0.75, cardSpace / 1068));
        setProfileScale(Number(scale.toFixed(3)));
      } else {
        setProfileScale(1);
      }

      const sec = sectionRef.current;
      if (!sec || vw <= 1030) return;
      const rect = sec.getBoundingClientRect();
      const span = Math.max(1, rect.height - window.innerHeight);
      if (rect.top <= 0 && rect.bottom >= window.innerHeight * 0.5) {
        const progress = Math.min(0.999, Math.max(0, -rect.top / span));
        const idx = Math.min(
          SHOWCASE_SELLERS.length - 1,
          Math.floor(progress * SHOWCASE_SELLERS.length)
        );
        setActiveSellerIdx(idx);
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

  const handleSelectProfession = (idx: number, e: React.MouseEvent) => {
    e.preventDefault();
    setActiveSellerIdx(idx);
    setActiveFeedTab('posts');
    const sec = sectionRef.current;
    if (sec && window.innerWidth > 1030) {
      const top = window.scrollY + sec.getBoundingClientRect().top;
      const span = Math.max(1, sec.offsetHeight - window.innerHeight);
      const targetY = top + (idx / SHOWCASE_SELLERS.length) * span + 12;
      window.scrollTo({ top: targetY, behavior: 'smooth' });
    }
  };

  const uniqueReviewers = useMemo(() => {
    const seen = new Set<string>();
    return profile.reviews.items.filter((it) => {
      if (seen.has(it.author.avatar)) return false;
      seen.add(it.author.avatar);
      return true;
    });
  }, [profile]);

  const filterChips = useMemo(() => {
    const base = [{ id: 'all', label: copy.feed.allReviews }];
    const usedIds = new Set(profile.reviews.items.map((it) => it.serviceId).filter(Boolean));
    for (const svc of profile.services) {
      if (usedIds.has(svc.id)) {
        base.push({ id: svc.id, label: svc.title });
      }
    }
    return base;
  }, [profile, copy.feed.allReviews]);

  const filteredReviews = useMemo(() => {
    if (reviewFilter === 'all') return profile.reviews.items;
    return profile.reviews.items.filter((it) => it.serviceId === reviewFilter);
  }, [profile, reviewFilter]);

  const extraReviewers = Math.max(0, profile.reviews.total - Math.min(uniqueReviewers.length, 3));

  const renderFeedPanel = () => {
    if (activeFeedTab === 'posts') {
      return (
        <div className="posts fw-posts">
          <div className="masonry fw-posts">
            {profile.posts.map((post) => (
              <PostTileCard key={post.id} post={post} profile={profile} copy={copy} />
            ))}
          </div>
          <aside className="rail fw-posts">
            <div className="rail fw-rail">
              <div className="head fw-rail">
                <h3 className="fw-rail">{copy.feed.tabs.services}</h3>
                <button
                  type="button"
                  className="view-all fw-rail"
                  onClick={() => setActiveFeedTab('services')}
                >
                  {copy.feed.viewAll}
                </button>
              </div>
              <ul className="fw-rail">
                {profile.services.slice(0, 4).map((svc) => {
                  const avif = optimizedAvifUrl(svc.thumb);
                  return (
                    <li key={svc.id}>
                      <button
                        type="button"
                        className="row fw-rail"
                        onClick={() => setActiveFeedTab('services')}
                      >
                        <span className="thumb fw-rail" style={{ width: 72, aspectRatio: '4 / 3', flex: 'none', overflow: 'hidden', borderRadius: 10 }}>
                          <picture className="fw-rail">
                            {avif && <source type="image/avif" srcSet={avif} />}
                            <img
                              src={assetUrl(svc.thumb)}
                              alt=""
                              loading="lazy"
                              decoding="async"
                              draggable={false}
                              className="fw-rail"
                            />
                          </picture>
                        </span>
                        <span className="copy fw-rail">
                          <span className="title fw-rail">{svc.title}</span>
                          <ServiceMeta service={svc} copy={copy} />
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </aside>
        </div>
      );
    }

    if (activeFeedTab === 'services') {
      return (
        <ul className="grid fw-grid">
          {profile.services.map((svc) => {
            const avif = optimizedAvifUrl(svc.thumb);
            return (
              <li key={svc.id}>
                <div className="card fw-grid">
                  <div className="thumb" style={{ aspectRatio: '4 / 3', overflow: 'hidden' }}>
                    <picture className="fw-grid">
                      {avif && <source type="image/avif" srcSet={avif} />}
                      <img
                        src={assetUrl(svc.thumb)}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        draggable={false}
                        className="fw-grid"
                      />
                    </picture>
                  </div>
                  <span className="title fw-grid">{svc.title}</span>
                  <ServiceMeta service={svc} copy={copy} />
                </div>
              </li>
            );
          })}
        </ul>
      );
    }

    if (activeFeedTab === 'reviews') {
      const verdict =
        profile.reviews.score >= 4.8
          ? copy.feed.verdict.excellent
          : profile.reviews.score >= 4.5
            ? copy.feed.verdict.veryGood
            : copy.feed.verdict.good;

      const dims: { key: keyof SellerProfile['reviews']['dimensions']; icon: React.ReactNode }[] = [
        {
          key: 'responseSpeed',
          icon: (
            <svg viewBox="0 0 24 24" className="fw-summary">
              <path d="M13 3 5 13.5h6L10 21l8-10.5h-6L13 3Z" />
            </svg>
          ),
        },
        {
          key: 'serviceQuality',
          icon: (
            <svg viewBox="0 0 24 24" className="fw-summary">
              <path d="M12 3 4.5 7.5v9L12 21l7.5-4.5v-9L12 3Z" />
              <path d="M12 8v4l3 2" />
            </svg>
          ),
        },
        {
          key: 'skill',
          icon: (
            <svg viewBox="0 0 24 24" className="fw-summary">
              <path d="M12 3.5 14.6 9l5.9.7-4.4 4 1.2 5.8L12 16.6l-5.3 2.9 1.2-5.8-4.4-4L9.4 9 12 3.5Z" />
            </svg>
          ),
        },
        {
          key: 'value',
          icon: (
            <svg viewBox="0 0 24 24" className="fw-summary">
              <path d="M3.5 12.5v-7a2 2 0 0 1 2-2h7l8 8-9 9-8-8Z" />
              <circle cx="8" cy="8" r="1.25" />
            </svg>
          ),
        },
      ];

      return (
        <div className="reviews fw-reviews">
          <div className="overview fw-reviews">
            <span className="role fw-reviews">{copy.feed.asSeller}</span>
            <div className="summary fw-summary">
              <div className="score fw-summary">
                <p className="number fw-summary">
                  {profile.reviews.score.toFixed(1)}{' '}
                  <span className="of fw-summary">{copy.feed.ofFive}</span>
                </p>
                <p className="verdict fw-summary">{verdict}</p>
                <p className="stars fw-summary">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <StarIcon key={i} size={15} color="#f2b33d" />
                  ))}
                </p>
              </div>
              <dl className="dimensions fw-summary">
                {dims.map(({ key, icon }) => (
                  <div key={key} className="dimension fw-summary">
                    <dt className="fw-summary">
                      <span className={`icon is-${key} fw-summary`} aria-hidden="true">
                        {icon}
                      </span>{' '}
                      {copy.feed.dimensions[key]}
                    </dt>
                    <dd className="fw-summary">{profile.reviews.dimensions[key].toFixed(1)}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <section className="digest fw-reviews">
              <header className="fw-reviews">
                <span className="faces fw-reviews" aria-hidden="true">
                  {uniqueReviewers.slice(0, 3).map((it) => (
                    <img
                      key={it.author.avatar}
                      src={assetUrl(it.author.avatar)}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="fw-reviews"
                    />
                  ))}
                  {extraReviewers > 0 && <span className="more fw-reviews">+{extraReviewers}</span>}
                </span>
                <div className="digest-copy fw-reviews">
                  <h3 className="fw-reviews">{copy.feed.summaryTitle(profile.name)}</h3>
                  <p className="fw-reviews">{copy.feed.summarySubtitle}</p>
                </div>
              </header>
              <ul className="fw-reviews">
                {profile.reviews.summary.map((line, i) => (
                  <li key={i} className="fw-reviews">
                    {line}
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <div className="list fw-reviews">
            <div className="filters fw-reviews" role="tablist">
              {filterChips.map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  role="tab"
                  aria-selected={reviewFilter === chip.id}
                  className={`fw-reviews ${reviewFilter === chip.id ? 'is-active' : ''}`}
                  onClick={() => setReviewFilter(chip.id)}
                >
                  {chip.label}
                </button>
              ))}
            </div>
            {filteredReviews.map((rev) => {
              const svc = profile.services.find((s) => s.id === rev.serviceId);
              const isOpen = Boolean(expandedReviews[rev.id]);
              return (
                <article key={rev.id} className="review fw-review">
                  <p className="score fw-review">
                    <StarIcon size={18} color="#f2b33d" />{' '}
                    <span>{rev.score.toFixed(1)}</span>
                  </p>
                  <blockquote className="fw-review">
                    <p className={`quote fw-review ${isOpen ? 'is-expanded' : ''}`}>{rev.text}</p>
                  </blockquote>
                  {rev.text.length > 100 && (
                    <button
                      type="button"
                      className="toggle fw-review"
                      onClick={() =>
                        setExpandedReviews((prev) => ({ ...prev, [rev.id]: !prev[rev.id] }))
                      }
                    >
                      {isOpen ? copy.feed.showLess : copy.feed.showMore}
                    </button>
                  )}
                  {rev.images && rev.images.length > 0 && (
                    <ul className="images fw-review">
                      {rev.images.map((imgSrc) => {
                        const avif = optimizedAvifUrl(imgSrc);
                        return (
                          <li key={imgSrc} className="fw-review">
                            <picture>
                              {avif && <source type="image/avif" srcSet={avif} />}
                              <img
                                src={assetUrl(imgSrc)}
                                alt=""
                                loading="lazy"
                                decoding="async"
                                draggable={false}
                              />
                            </picture>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  <footer className="author fw-review">
                    <img
                      className="avatar fw-review"
                      src={assetUrl(rev.author.avatar)}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      draggable={false}
                    />
                    <div className="who fw-review">
                      <p className="name fw-review">
                        <strong>{rev.author.name}</strong>
                        {svc && (
                          <>
                            {' '}
                            <span className="sep fw-review" aria-hidden="true">
                              –
                            </span>{' '}
                            <span className="service fw-review">{svc.title}</span>
                          </>
                        )}
                      </p>
                      <p className="date fw-review">{formatReviewDate(rev.date, locale)}</p>
                    </div>
                  </footer>
                </article>
              );
            })}
          </div>
        </div>
      );
    }

    // About tab
    const about = profile.about;
    return (
      <div className="about fw-about">
        {about.experience && about.experience.length > 0 && (
          <section className="fw-about">
            <h3 className="fw-about">{copy.feed.work}</h3>
            <ul className="fw-about">
              {about.experience.map((exp) => (
                <li key={exp.id} className="fw-about">
                  <div className="logo fw-logo-chip">
                    {exp.logo ? (
                      <img src={assetUrl(exp.logo)} alt="" />
                    ) : (
                      exp.company.slice(0, 2).toUpperCase()
                    )}
                  </div>
                  <div className="fw-about">
                    <span className="headline fw-about">
                      <span>
                        {exp.role} · {exp.company}
                      </span>
                      {exp.end === null && (
                        <span className="badge fw-about">{copy.feed.present}</span>
                      )}
                    </span>
                    <span className="dates fw-about">
                      {formatDateMonth(exp.start, locale)} –{' '}
                      {exp.end ? formatDateMonth(exp.end, locale) : copy.feed.present}
                    </span>
                    {exp.summary && <p className="summary fw-about">{exp.summary}</p>}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {about.education && about.education.length > 0 && (
          <section className="fw-about">
            <h3 className="fw-about">{copy.feed.education}</h3>
            <ul className="fw-about">
              {about.education.map((edu) => (
                <li key={edu.id} className="fw-about">
                  <div className="logo fw-logo-chip">
                    {edu.logo ? (
                      <img src={assetUrl(edu.logo)} alt="" />
                    ) : (
                      edu.school.slice(0, 2).toUpperCase()
                    )}
                  </div>
                  <div className="fw-about">
                    <span className="headline fw-about">
                      <span>
                        {edu.school} · {edu.degree}
                      </span>
                    </span>
                    {(edu.field || (edu.start && edu.end)) && (
                      <span className="dates fw-about">
                        {[
                          edu.field,
                          edu.start && edu.end
                            ? `${formatDateMonth(edu.start, locale)} – ${formatDateMonth(edu.end, locale)}`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {about.skills && about.skills.length > 0 && (
          <section className="fw-about">
            <h3 className="fw-about">{copy.feed.skills}</h3>
            <ul className="chips fw-about">
              {about.skills.map((skill) => (
                <li key={skill} className="fw-about">
                  {skill}
                </li>
              ))}
            </ul>
          </section>
        )}

        {about.certificates && about.certificates.length > 0 && (
          <section className="fw-about">
            <h3 className="fw-about">{copy.feed.certificates}</h3>
            <ul className="plain fw-about">
              {about.certificates.map((cert) => (
                <li key={cert.id} className="fw-about">
                  <span className="headline fw-about">
                    <span>{cert.title}</span>
                  </span>
                  <span className="dates fw-about">
                    {copy.feed.issued(formatDateMonth(cert.issued, locale))} ·{' '}
                    {copy.feed.issuer(cert.issuer)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {about.languages && about.languages.length > 0 && (
          <section className="fw-about">
            <h3 className="fw-about">{copy.feed.languages}</h3>
            <ul className="plain fw-about">
              {about.languages.map((lang) => (
                <li key={lang.id} className="fw-about">
                  <span className="headline fw-about">
                    <span>{lang.name}</span>
                  </span>
                  <span className="dates fw-about">{lang.level}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {about.awards && about.awards.length > 0 && (
          <section className="fw-about">
            <h3 className="fw-about">{copy.feed.awards}</h3>
            <ul className="plain fw-about">
              {about.awards.map((award) => (
                <li key={award} className="fw-about">
                  <span className="headline fw-about">
                    <span>{award}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    );
  };

  const avatarAvif = optimizedAvifUrl(profile.avatar);
  const coverAvif = optimizedAvifUrl(profile.cover);
  const feedTabs: FeedTab[] = ['posts', 'services', 'reviews', 'about'];

  return (
    <section
      ref={sectionRef}
      id="profile-showcase"
      className="start-selling-profile"
      aria-label={copy.profile.showcase}
      data-start-selling-scene="active"
      style={{ height: '3655px' }}
    >
      <div
        ref={stickyRef}
        className="start-selling-profile-sticky"
        style={{ '--profile-scale': profileScale } as React.CSSProperties}
      >
        <div className="start-selling-profile-chrome is-rail-in">
          <div
            className="start-selling-profile-tabs is-rail-in"
            role="tablist"
            aria-orientation="vertical"
            aria-label={copy.profile.occupations}
          >
            {SHOWCASE_SELLERS.map((s, idx) => (
              <a
                key={s.id}
                id={`profile-showcase-${s.id}-tab`}
                href={`#profile-showcase-${s.id}`}
                role="tab"
                aria-selected={activeSellerIdx === idx}
                aria-controls={`profile-showcase-${s.id}`}
                className={`start-selling-profile-tab ${activeSellerIdx === idx ? 'is-active' : ''}`}
                style={{ '--tab-i': idx } as React.CSSProperties}
                onClick={(e) => handleSelectProfession(idx, e)}
              >
                <span className="start-selling-profile-tab-label">{s.label}</span>
              </a>
            ))}
          </div>

          <div className="start-selling-profile-card-wrap">
            <div className="start-selling-profile-viewport">
              <div
                id={`profile-showcase-${profile.id}`}
                className="start-selling-profile-body"
                role="tabpanel"
              >
                <p className="start-selling-profile-crumb">{copy.profile.profileOf(profile.name)}</p>

                <div className="start-selling-profile-hero">
                  <div className="start-selling-profile-identity">
                    <div className="start-selling-profile-avatar-wrap">
                      <picture>
                        {avatarAvif && <source type="image/avif" srcSet={avatarAvif} />}
                        <img
                          className="start-selling-profile-avatar"
                          src={assetUrl(profile.avatar)}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          draggable={false}
                        />
                      </picture>
                      <span className="start-selling-profile-online" aria-hidden="true" />
                    </div>

                    <div className="start-selling-profile-meta">
                      <h3 className="start-selling-profile-name">{profile.name}</h3>
                      <div className="start-selling-profile-handle-row">
                        <span className="start-selling-profile-handle">{profile.handle}</span>
                        <span
                          className="start-selling-profile-claim"
                          role="button"
                          tabIndex={0}
                          onClick={() =>
                            setClaimed((prev) => ({ ...prev, [profile.id]: !prev[profile.id] }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setClaimed((prev) => ({ ...prev, [profile.id]: !prev[profile.id] }));
                            }
                          }}
                          style={{ cursor: 'pointer', color: claimed[profile.id] ? '#0074e2' : undefined }}
                        >
                          <img
                            src={assetUrl('/selling/icons/claim.svg')}
                            alt=""
                            loading="lazy"
                            decoding="async"
                          />{' '}
                          {copy.profile.claim}
                        </span>
                        <span className="start-selling-profile-social">·</span>
                        <span className="start-selling-profile-followers">
                          {copy.profile.followersCount(
                            formatFollowers(profile.followers, profile.followersPlus)
                          )}
                        </span>
                      </div>
                      <p className="start-selling-profile-bio">{profile.bio}</p>
                      <p className="start-selling-profile-location is-compact">
                        <img
                          src={assetUrl('/selling/icons/pin.svg')}
                          alt=""
                          loading="lazy"
                          decoding="async"
                        />{' '}
                        {profile.location}
                      </p>

                      <div className="start-selling-profile-stats">
                        <div>
                          <strong>
                            {formatMoney(profile.stats.earned)}
                            {profile.stats.earnedAtLeast ? '+' : ''}
                          </strong>{' '}
                          <span>{copy.common.earned}</span>
                        </div>
                        <div>
                          <strong>{profile.stats.orders}</strong>{' '}
                          <span>{copy.common.orders}</span>
                        </div>
                        <div>
                          <strong>{profile.stats.rehires}</strong>{' '}
                          <span>{copy.common.rehires}</span>
                        </div>
                        <div>
                          <strong>★{profile.stats.rating.toFixed(1)}</strong>{' '}
                          <span>{copy.common.rating}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="start-selling-profile-cover-block">
                    <picture>
                      {coverAvif && <source type="image/avif" srcSet={coverAvif} />}
                      <img
                        className="start-selling-profile-cover"
                        src={assetUrl(profile.cover)}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        draggable={false}
                      />
                    </picture>
                    <div className="start-selling-profile-tags-row">
                      <ul className="start-selling-profile-tags">
                        {profile.tags.map((tag) => (
                          <li key={tag}>{tag}</li>
                        ))}
                      </ul>
                      <p className="start-selling-profile-location">
                        <img
                          src={assetUrl('/selling/icons/pin.svg')}
                          alt=""
                          loading="lazy"
                          decoding="async"
                        />{' '}
                        {profile.location}
                      </p>
                    </div>
                  </div>
                </div>

                <section className="feed fw-feed" aria-label="Profile feed">
                  <div className="tabs fw-feed" role="tablist">
                    {feedTabs.map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        role="tab"
                        aria-selected={activeFeedTab === tab}
                        className={`fw-feed ${activeFeedTab === tab ? 'is-active' : ''}`}
                        onClick={() => setActiveFeedTab(tab)}
                      >
                        {copy.feed.tabs[tab]}
                      </button>
                    ))}
                  </div>
                  <div className="body fw-feed" role="tabpanel">
                    <div key={`${profile.id}-${activeFeedTab}`} className="panel fw-feed">
                      {renderFeedPanel()}
                    </div>
                  </div>
                </section>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
