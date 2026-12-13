import React from 'react';
import { assetUrl } from '../data/assets';
import { ArrowRightIcon, CloseIcon } from './Icons';
import { SellingCopy } from '../data/i18n';

interface AppTopBarProps {
  copy: SellingCopy['appBar'];
  visible: boolean;
  onOpenAppModal: () => void;
  onDismiss: () => void;
}

export const AppTopBar: React.FC<AppTopBarProps> = ({
  copy,
  visible,
  onOpenAppModal,
  onDismiss,
}) => {
  if (!visible) return null;

  return (
    <div className="app-banner fw-app-banner" data-app-banner="top-bar">
      <div className="frame fw-topbar">
        <section className="app-top-bar slide fw-topbar" aria-label={copy.message}>
          <span
            className="app-icon fw-app-icon"
            style={{ '--app-icon-default': '24px' } as React.CSSProperties}
          >
            <img
              className="fw-app-icon"
              src={assetUrl('/selling/app/app-icon.webp')}
              alt=""
              loading="eager"
              decoding="async"
            />
          </span>
          <p className="message fw-topbar">{copy.message}</p>
          <button
            type="button"
            className="sb-link get-app fw-link"
            onClick={onOpenAppModal}
          >
            <span className="label fw-topbar">{copy.getApp}</span>
            <span className="arrow fw-topbar">
              <span className="sb-icon fw-icon">
                <ArrowRightIcon size={14} />
              </span>
            </span>
          </button>
          <button
            type="button"
            className="sb-button is-icon-only sb-icon-button close fw-btn"
            aria-label="Close"
            onClick={onDismiss}
          >
            <span className="sb-icon fw-icon">
              <CloseIcon size={18} />
            </span>
          </button>
        </section>
      </div>
    </div>
  );
};
