import React, { useEffect, useRef, useState } from 'react';
import { assetUrl, UNDERLINE_PATHS, UNDERLINE_VIEWBOX } from '../data/assets';
import { LocaleCode, SellingCopy } from '../data/i18n';
import { AppQrSvg } from './Icons';

interface AppBandProps {
  locale: LocaleCode;
  copy: SellingCopy;
}

export const AppBand: React.FC<AppBandProps> = ({ locale, copy }) => {
  const sectionRef = useRef<HTMLElement>(null);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;

    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) setSeen(true);
      },
      { threshold: 0.2 }
    );
    obs.observe(el);

    let raf = 0;
    const updateShrink = () => {
      raf = 0;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight;
      const startY = vh * 0.9;
      const endY = vh * 0.2;
      const shrink =
        rect.top >= startY ? 1 : rect.top <= endY ? 0 : (rect.top - endY) / (startY - endY);
      el.style.setProperty('--band-shrink', String(shrink));
    };

    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(updateShrink);
    };
    updateShrink();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });

    return () => {
      obs.disconnect();
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  return (
    <section
      ref={sectionRef}
      className={`start-selling-app-band fw-band ${seen ? 'seen' : ''}`}
      aria-labelledby="app-band-heading"
      data-start-selling-scene="active"
      style={{ '--band-shrink': 0 } as React.CSSProperties}
    >
      <div className="panel fw-band">
        <h2 id="app-band-heading" className="fw-band">
          <span className="muted fw-band">{copy.app.bandTitle.muted}</span>
          <span className="accent fw-band">
            {copy.app.bandTitle.lead}{' '}
            <span className="emph fw-band">
              {copy.app.bandTitle.accent}
              <svg
                className="underline fw-band"
                viewBox={UNDERLINE_VIEWBOX}
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path d={UNDERLINE_PATHS[0]} pathLength={1} className="fw-band" />
              </svg>
            </span>
          </span>
        </h2>

        <article className="ticket fw-band">
          <div className="main fw-band">
            <div className="head fw-band">
              <span
                className="app-icon fw-app-icon"
                aria-hidden="true"
                style={{ '--app-icon-default': '104px' } as React.CSSProperties}
              >
                <img
                  src={assetUrl('/selling/app/app-icon.webp')}
                  alt=""
                  width={104}
                  height={104}
                  draggable={false}
                  className="fw-app-icon"
                />
              </span>
              <div className="title fw-band">
                <p className="name fw-band">fastwork.com</p>
                <p className="subtitle fw-band">Portfolio &amp; Jobs</p>
              </div>
            </div>

            <dl className="facts fw-band">
              {copy.app.facts.map((fact) => (
                <div key={fact.label} className="fact fw-band">
                  <dt className="fw-band">{fact.label}</dt>
                  <dd className="fw-band">{fact.value}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="stub fw-band">
            <div className="code fw-band">
              <AppQrSvg variant="band" label={copy.app.qrLabel} className="app-qr qr fw-qr" />
              <span className="scan fw-band">{copy.app.scan}</span>
            </div>

            <div className="stores fw-band">
              <a
                className="badge fw-band"
                href="https://apps.apple.com/th/app/fastwork-com-portfolio-jobs/id6803826504"
                target="_blank"
                rel="noopener noreferrer"
              >
                <img
                  src={assetUrl(`/selling/app/${locale}/app-store.svg`)}
                  alt={copy.app.badges['app-store']}
                  className="fw-band"
                />
              </a>
              <a
                className="badge fw-band"
                href="https://play.google.com/store/apps/details?id=com.fastwork.pro&pcampaignid=web_share"
                target="_blank"
                rel="noopener noreferrer"
              >
                <img
                  src={assetUrl(`/selling/app/${locale}/google-play.svg`)}
                  alt={copy.app.badges['google-play']}
                  className="fw-band"
                />
              </a>
            </div>
          </div>
        </article>
      </div>
    </section>
  );
};
