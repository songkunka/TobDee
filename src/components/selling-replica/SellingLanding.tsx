'use client';

import React, { useEffect, useRef } from 'react';
import './styles/tobdee-landing.css';
import { AppBand } from './components/AppBand';
import { CommissionSection } from './components/CommissionSection';
import { HeroSection } from './components/HeroSection';
import { PainSection } from './components/PainSection';
import { PlatformSection } from './components/PlatformSection';
import { ProfileShowcase } from './components/ProfileShowcase';
import { TopNav } from './components/TopNav';

export function SellingLanding() {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const targets = root.querySelectorAll('.tb-reveal');
    const obs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            obs.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12 },
    );

    targets.forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, []);

  return (
    <div id="top" ref={rootRef} className="tb-landing-root">
      <TopNav />

      <main>
        <HeroSection />
        <ProfileShowcase />
        <PainSection />
        <CommissionSection />
        <PlatformSection />
        <AppBand />
      </main>
    </div>
  );
}
