'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import './styles/tokens.css';
import './styles/selling.css';
import { AppBand } from './components/AppBand';
import { AppTopBar } from './components/AppTopBar';
import { CommissionSection } from './components/CommissionSection';
import { FutureSection } from './components/FutureSection';
import { HeroSection } from './components/HeroSection';
import { AppQrModal } from './components/Modals';
import { PainSection } from './components/PainSection';
import { PlatformSection } from './components/PlatformSection';
import { TopNav } from './components/TopNav';
import { COPY, LocaleCode } from './data/i18n';

export function SellingLanding() {
  const router = useRouter();
  const [locale, setLocale] = useState<LocaleCode>('th');
  const [topBarVisible, setTopBarVisible] = useState(true);
  const [appModalOpen, setAppModalOpen] = useState(false);

  const copy = COPY[locale];

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const handleGetStarted = () => {
    router.push('/login');
  };

  return (
    <div id="top" className="selling-replica-root">
      <div className="app-banner-layer fw-shell">
        <AppTopBar
          copy={copy.appBar}
          visible={topBarVisible}
          onOpenAppModal={() => setAppModalOpen(true)}
          onDismiss={() => setTopBarVisible(false)}
        />
      </div>

      <div className="start-selling fw-shell">
        <TopNav
          locale={locale}
          copy={copy}
          onLocaleChange={setLocale}
          onGetStarted={handleGetStarted}
        />

        <main className="fw-shell">
          <HeroSection copy={copy} onGetStarted={handleGetStarted} />
          <FutureSection
            locale={locale}
            copy={copy}
            onGetStarted={handleGetStarted}
          />
          <PainSection copy={copy} />
          <CommissionSection copy={copy} onGetStarted={handleGetStarted} />
          <PlatformSection copy={copy} />
          <AppBand locale={locale} copy={copy} />
        </main>
      </div>

      <AppQrModal
        open={appModalOpen}
        locale={locale}
        copy={copy}
        onClose={() => setAppModalOpen(false)}
      />
    </div>
  );
}
