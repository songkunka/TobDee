'use client';

import React, { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import './styles/tobdee-landing.css';
import { AppBand } from './components/AppBand';
import { CommissionSection } from './components/CommissionSection';
import { HeroSection } from './components/HeroSection';
import { PainSection } from './components/PainSection';
import { PlatformSection } from './components/PlatformSection';
import { ProfileShowcase } from './components/ProfileShowcase';
import { TopNav } from './components/TopNav';

export function SellingLanding() {
  const router = useRouter();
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

  const handleGetStarted = () => {
    router.push('/login');
  };

  return (
    <div id="top" ref={rootRef} className="tb-landing-root">
      <TopNav onGetStarted={handleGetStarted} />

      <main>
        <HeroSection onGetStarted={handleGetStarted} />
        <ProfileShowcase onGetStarted={handleGetStarted} />
        <PainSection />
        <CommissionSection onGetStarted={handleGetStarted} />
        <PlatformSection />
        <AppBand onGetStarted={handleGetStarted} />
      </main>
    </div>
  );
}
