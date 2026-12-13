import React, { useEffect, useRef, useState } from 'react';
import { assetUrl } from '../data/assets';
import { LocaleCode, SellingCopy } from '../data/i18n';
import { AppQrSvg, CloseIcon, FastworkMark } from './Icons';

interface AppQrModalProps {
  open: boolean;
  locale: LocaleCode;
  copy: SellingCopy;
  onClose: () => void;
}

export const AppQrModal: React.FC<AppQrModalProps> = ({ open, locale, copy, onClose }) => {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className="sb-dialog app-qr-takeover"
      aria-label={copy.app.dialogLabel}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div
        className="takeover fw-qr-modal"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <button
          type="button"
          className="sb-button is-icon-only sb-icon-button close fw-btn"
          aria-label={copy.common.close}
          onClick={onClose}
        >
          <span className="sb-icon fw-icon">
            <CloseIcon size={20} />
          </span>
        </button>

        <div className="zoom fw-qr-modal" style={{ '--zoom': '1.2' } as React.CSSProperties}>
          <div className="full fw-qr-modal" style={{ '--ticket-w': '260px' } as React.CSSProperties}>
            <div className="paper fw-qr-modal">
              <span className="scan fw-qr-modal">{copy.app.scan}</span>
              <AppQrSvg variant="modal" label={copy.app.qrLabel} className="app-qr qr fw-qr" />
              <div className="stub fw-qr-modal">
                <span
                  className="app-icon fw-app-icon"
                  style={{ '--app-icon-size': '40px' } as React.CSSProperties}
                >
                  <img
                    className="fw-app-icon"
                    src={assetUrl('/selling/app/app-icon.webp')}
                    alt=""
                  />
                </span>
                <div className="listing fw-qr-modal">
                  <strong className="fw-qr-modal">fastwork.com</strong>
                  <span className="subtitle fw-qr-modal">Portfolio &amp; Jobs</span>
                  <div className="platforms fw-qr-modal">
                    <span
                      className="marks fw-marks"
                      style={{ '--mark-h': '14px' } as React.CSSProperties}
                    >
                      <img src={assetUrl('/selling/app/apple-mark.svg')} alt="" className="fw-marks" />
                      <img src={assetUrl('/selling/app/google-play-mark.svg')} alt="" className="fw-marks" />
                    </span>
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'center', padding: '14px 0 18px' }}>
                <a
                  href="https://apps.apple.com/th/app/fastwork-com-portfolio-jobs/id6803826504"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <img
                    src={assetUrl(`/selling/app/${locale}/app-store.svg`)}
                    alt={copy.app.badges['app-store']}
                    style={{ height: 34, width: 'auto' }}
                  />
                </a>
                <a
                  href="https://play.google.com/store/apps/details?id=com.fastwork.pro"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <img
                    src={assetUrl(`/selling/app/${locale}/google-play.svg`)}
                    alt={copy.app.badges['google-play']}
                    style={{ height: 34, width: 'auto' }}
                  />
                </a>
              </div>
            </div>
          </div>
        </div>
        <p className="hint fw-qr-modal">{copy.app.dismissHint}</p>
      </div>
    </dialog>
  );
};

interface GetStartedModalProps {
  open: boolean;
  copy: SellingCopy;
  onClose: () => void;
}

export const GetStartedModal: React.FC<GetStartedModalProps> = ({ open, copy, onClose }) => {
  const [handle, setHandle] = useState('');
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!open) {
      setSubmitted(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const cleanHandle = (handle || copy.onboardingModal.handlePlaceholder)
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '');

  return (
    <div
      className={`why-bring ${open ? 'is-open' : ''}`}
      role="presentation"
      aria-hidden={!open}
    >
      <button
        type="button"
        className="why-bring-backdrop"
        aria-label={copy.why.closeDialog}
        onClick={onClose}
      />
      <div
        className="why-bring-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="get-started-modal-title"
      >
        <button
          type="button"
          className="why-bring-close"
          aria-label={copy.why.closeDialog}
          onClick={onClose}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6.5 6.5L17.5 17.5M17.5 6.5L6.5 17.5" />
          </svg>
        </button>

        <div className="why-bring-body" style={{ gap: 28 }}>
          <div className="why-bring-header">
            <FastworkMark className="why-bring-mark" />
            <div className="why-bring-intro">
              <h2 id="get-started-modal-title" style={{ whiteSpace: 'normal' }}>
                {submitted ? copy.onboardingModal.successTitle : copy.onboardingModal.title}
              </h2>
              <p>
                {submitted
                  ? copy.onboardingModal.successBody(cleanHandle)
                  : copy.onboardingModal.subtitle}
              </p>
            </div>
          </div>

          {!submitted ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setSubmitted(true);
              }}
              style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  border: '1.5px solid #d4d8df',
                  borderRadius: 999,
                  padding: '6px 8px 6px 20px',
                  background: '#f8fafc',
                  gap: 6,
                }}
              >
                <span style={{ color: '#6b7280', fontWeight: 500, fontSize: 15 }}>
                  fastwork.com/@
                </span>
                <input
                  type="text"
                  value={handle}
                  onChange={(e) => setHandle(e.target.value)}
                  placeholder={copy.onboardingModal.handlePlaceholder}
                  style={{
                    border: 0,
                    outline: 0,
                    background: 'transparent',
                    flex: 1,
                    fontSize: 16,
                    fontWeight: 600,
                    color: '#171717',
                    minWidth: 0,
                  }}
                />
                <button
                  type="submit"
                  style={{
                    background: '#131922',
                    color: '#fff',
                    border: 0,
                    borderRadius: 999,
                    padding: '10px 20px',
                    fontWeight: 600,
                    fontSize: 14,
                    cursor: 'pointer',
                  }}
                >
                  {copy.onboardingModal.cta}
                </button>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 16,
                  padding: 16,
                  borderRadius: 16,
                  background: '#f5f6f8',
                  marginTop: 8,
                }}
              >
                <AppQrSvg
                  variant="modal"
                  label={copy.app.qrLabel}
                  className="app-qr qr fw-qr"
                  style={{ width: 76, height: 76, flex: 'none' }}
                />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <strong style={{ fontSize: 14, color: '#2b313b' }}>fastwork.com app</strong>
                  <p style={{ margin: 0, fontSize: 13, color: '#50555e', lineHeight: 1.45 }}>
                    {copy.onboardingModal.orDownload}
                  </p>
                </div>
              </div>
            </form>
          ) : (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 16,
                padding: 20,
                background: '#f0fdf4',
                borderRadius: 16,
                border: '1px solid #bbf7d0',
              }}
            >
              <strong style={{ fontSize: 18, color: '#166534' }}>
                fastwork.com/@{cleanHandle}
              </strong>
              <button
                type="button"
                onClick={onClose}
                style={{
                  background: '#131922',
                  color: '#fff',
                  border: 0,
                  borderRadius: 999,
                  padding: '10px 24px',
                  fontWeight: 500,
                  fontSize: 15,
                  cursor: 'pointer',
                }}
              >
                {copy.common.close}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
