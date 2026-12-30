'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/profile-ui/WorkspaceUI';
import type {
  KycRejectionReason,
  NormalizedIdentityStatus,
  UserIdentitySummary,
} from '@/modules/identity/service';

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const SUBMIT_TIMEOUT_MS = 45_000;

interface IappVerifySuccessData {
  status: NormalizedIdentityStatus;
  isVerifiedByLiveProvider: boolean;
  provider: string;
  verifiedAt: string | null;
  expiresAt: string | null;
  rejectionReason: KycRejectionReason | null;
}

interface IappVerifyEnvelope {
  ok: boolean;
  data?: IappVerifySuccessData;
  error?: {
    code?: string;
    messageKey?: string;
    details?: {
      field?: string;
      reason?: string;
    };
  };
}

export interface EmbeddedIappKycFlowProps {
  onCompleted: (summary: UserIdentitySummary) => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function validateClientImage(file: File | null | undefined): string | null {
  if (!file) return 'กรุณาเลือกรูปภาพก่อนดำเนินการต่อ';
  if (!ALLOWED_MIMES.has(file.type)) {
    return 'รองรับเฉพาะไฟล์ภาพนามสกุล JPG, PNG หรือ WebP เท่านั้น';
  }
  if (file.size <= 0) {
    return 'ไฟล์ภาพไม่สมบูรณ์ กรุณาถ่ายหรือเลือกภาพใหม่อีกครั้ง';
  }
  if (file.size > MAX_FILE_BYTES) {
    return 'ขนาดไฟล์ต้องไม่เกิน 5 MB กรุณาถ่ายภาพใหม่หรือย่อขนาดภาพ';
  }
  return null;
}

function mapUploadApiError(
  code: string | undefined,
  details: { field?: string; reason?: string } | undefined,
): string {
  if (code === 'ERR_UNAUTHENTICATED') {
    return 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่อีกครั้ง';
  }
  if (code === 'ERR_CONFIG_NOT_CONFIGURED') {
    return 'ระบบตรวจสอบตัวตนกำลังปิดปรับปรุงชั่วคราว กรุณาลองใหม่ภายหลัง';
  }
  const fieldLabel =
    details?.field === 'idCardFront'
      ? 'ภาพด้านหน้าบัตรประชาชน'
      : details?.field === 'selfie'
        ? 'ภาพใบหน้าตรง'
        : 'ไฟล์ภาพที่ส่ง';

  switch (details?.reason) {
    case 'invalid_image_size':
    case 'file_too_large':
      return `${fieldLabel}มีขนาดไม่ถูกต้องหรือเกิน 5 MB กรุณาถ่ายหรือเลือกภาพใหม่`;
    case 'unsupported_image_mime':
    case 'unsupported_mime_type':
    case 'invalid_image_signature':
      return `${fieldLabel}ไม่ใช่ไฟล์ภาพ JPG, PNG หรือ WebP ที่ถูกต้อง กรุณาเลือกภาพใหม่`;
    case 'missing_image_file':
    case 'missing_file':
      return `กรุณาแนบ${fieldLabel}ให้ครบถ้วนก่อนส่งตรวจสอบ`;
    case 'invalid_multipart_body':
      return 'รูปแบบข้อมูลการอัปโหลดไม่ถูกต้อง กรุณาเลือกภาพทั้งสองแล้วลองส่งใหม่อีกครั้ง';
    case 'iapp_verification_failed':
      return 'ระบบตรวจสอบตัวตนขัดข้องชั่วคราว กรุณาลองส่งตรวจสอบใหม่อีกครั้ง';
    default:
      return 'ไม่สามารถส่งตรวจข้อมูลได้ในขณะนี้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่อีกครั้ง';
  }
}

export function EmbeddedIappKycFlow({ onCompleted }: EmbeddedIappKycFlowProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);

  const [idCardFile, setIdCardFile] = useState<File | null>(null);
  const [idCardUrl, setIdCardUrl] = useState<string | null>(null);
  const [idCardError, setIdCardError] = useState<string | null>(null);

  const [selfieFile, setSelfieFile] = useState<File | null>(null);
  const [selfieUrl, setSelfieUrl] = useState<string | null>(null);
  const [selfieError, setSelfieError] = useState<string | null>(null);

  const [cameraState, setCameraState] = useState<
    'idle' | 'starting' | 'active' | 'fallback'
  >('idle');
  const [cameraHint, setCameraHint] = useState<string | null>(null);

  const [consentAccepted, setConsentAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const idCardCameraInputRef = useRef<HTMLInputElement | null>(null);
  const idCardGalleryInputRef = useRef<HTMLInputElement | null>(null);
  const selfieCameraInputRef = useRef<HTMLInputElement | null>(null);
  const selfieGalleryInputRef = useRef<HTMLInputElement | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const idCardUrlRef = useRef<string | null>(null);
  const selfieUrlRef = useRef<string | null>(null);
  const mountedRef = useRef(true);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const replaceIdCard = useCallback((file: File | null) => {
    if (idCardUrlRef.current) {
      URL.revokeObjectURL(idCardUrlRef.current);
      idCardUrlRef.current = null;
    }
    if (file) {
      const nextUrl = URL.createObjectURL(file);
      idCardUrlRef.current = nextUrl;
      setIdCardUrl(nextUrl);
      setIdCardFile(file);
    } else {
      setIdCardUrl(null);
      setIdCardFile(null);
    }
  }, []);

  const replaceSelfie = useCallback((file: File | null) => {
    if (selfieUrlRef.current) {
      URL.revokeObjectURL(selfieUrlRef.current);
      selfieUrlRef.current = null;
    }
    if (file) {
      const nextUrl = URL.createObjectURL(file);
      selfieUrlRef.current = nextUrl;
      setSelfieUrl(nextUrl);
      setSelfieFile(file);
    } else {
      setSelfieUrl(null);
      setSelfieFile(null);
    }
  }, []);

  const startFrontCamera = useCallback(async () => {
    stopCamera();
    setSelfieError(null);
    setCameraHint(null);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setCameraState('fallback');
      setCameraHint(
        'เบราว์เซอร์นี้ไม่รองรับการเปิดกล้องสด คุณสามารถถ่ายภาพหรือเลือกรูปใบหน้าจากอุปกรณ์แทนได้',
      );
      return;
    }

    setCameraState('starting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'user' },
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
        audio: false,
      });

      if (!mountedRef.current) {
        for (const track of stream.getTracks()) track.stop();
        return;
      }

      streamRef.current = stream;
      setCameraState('active');
    } catch {
      if (!mountedRef.current) return;
      setCameraState('fallback');
      setCameraHint(
        'ไม่สามารถเปิดกล้องหน้าบนเบราว์เซอร์ได้ กรุณาใช้ปุ่มถ่ายภาพจากกล้องอุปกรณ์หรือเลือกรูปภาพแทน',
      );
    }
  }, [stopCamera]);

  // Attach active MediaStream once the <video> element renders.
  useEffect(() => {
    if (cameraState !== 'active' || !videoRef.current || !streamRef.current) {
      return;
    }
    const videoEl = videoRef.current;
    videoEl.srcObject = streamRef.current;
    void videoEl.play().catch(() => {
      // Autoplay fallback handled by playsInline + muted attributes.
    });
  }, [cameraState]);

  // Stop camera automatically whenever leaving Step 2 or once selfie is captured.
  useEffect(() => {
    if (step !== 2 || selfieFile) {
      stopCamera();
      setCameraState((prev) => (prev === 'active' || prev === 'starting' ? 'idle' : prev));
    }
  }, [step, selfieFile, stopCamera]);

  // Clean up all Object URLs and active MediaStream tracks on unmount.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopCamera();
      if (idCardUrlRef.current) {
        URL.revokeObjectURL(idCardUrlRef.current);
        idCardUrlRef.current = null;
      }
      if (selfieUrlRef.current) {
        URL.revokeObjectURL(selfieUrlRef.current);
        selfieUrlRef.current = null;
      }
    };
  }, [stopCamera]);

  function handleIdCardFileChange(fileList: FileList | null) {
    const file = fileList?.[0];
    if (!file) return;
    const error = validateClientImage(file);
    if (error) {
      setIdCardError(error);
      return;
    }
    setIdCardError(null);
    setSubmitError(null);
    replaceIdCard(file);
  }

  function handleSelfieFileChange(fileList: FileList | null) {
    const file = fileList?.[0];
    if (!file) return;
    const error = validateClientImage(file);
    if (error) {
      setSelfieError(error);
      return;
    }
    stopCamera();
    setCameraState('idle');
    setSelfieError(null);
    setSubmitError(null);
    replaceSelfie(file);
  }

  function handleCaptureFromVideo() {
    const video = videoRef.current;
    if (!video || video.videoWidth <= 0 || video.videoHeight <= 0) {
      setSelfieError('กล้องยังไม่พร้อมถ่ายภาพ กรุณารอสักครู่แล้วลองอีกครั้ง');
      return;
    }

    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
    const width = Math.max(1, Math.round(video.videoWidth * scale));
    const height = Math.max(1, Math.round(video.videoHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setSelfieError('ไม่สามารถบันทึกภาพจากกล้องได้ กรุณาใช้ปุ่มถ่ายภาพจากอุปกรณ์แทน');
      return;
    }

    ctx.drawImage(video, 0, 0, width, height);
    canvas.toBlob(
      (blob) => {
        if (!mountedRef.current) return;
        if (!blob) {
          setSelfieError('ไม่สามารถบันทึกภาพใบหน้าได้ กรุณาลองใหม่อีกครั้ง');
          return;
        }
        const captured = new File([blob], 'selfie.jpg', { type: 'image/jpeg' });
        const validationError = validateClientImage(captured);
        if (validationError) {
          setSelfieError(validationError);
          return;
        }
        stopCamera();
        setCameraState('idle');
        setSelfieError(null);
        setSubmitError(null);
        replaceSelfie(captured);
      },
      'image/jpeg',
      0.9,
    );
  }

  function handleRetakeIdCard() {
    replaceIdCard(null);
    setIdCardError(null);
    setSubmitError(null);
    if (idCardCameraInputRef.current) idCardCameraInputRef.current.value = '';
    if (idCardGalleryInputRef.current) idCardGalleryInputRef.current.value = '';
  }

  function handleRetakeSelfie() {
    replaceSelfie(null);
    setSelfieError(null);
    setSubmitError(null);
    if (selfieCameraInputRef.current) selfieCameraInputRef.current.value = '';
    if (selfieGalleryInputRef.current) selfieGalleryInputRef.current.value = '';
  }

  async function handleSubmit() {
    if (submitting || !idCardFile || !selfieFile || !consentAccepted) return;
    setSubmitting(true);
    setSubmitError(null);

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), SUBMIT_TIMEOUT_MS);

    try {
      const formData = new FormData();
      formData.append('idCardFront', idCardFile);
      formData.append('selfie', selfieFile);

      const response = await fetch('/api/v1/identity/iapp/verify', {
        method: 'POST',
        body: formData,
        cache: 'no-store',
        signal: controller.signal,
      });

      const payload = (await response.json().catch(() => null)) as
        | IappVerifyEnvelope
        | null;

      if (!mountedRef.current) return;

      if (!response.ok || !payload?.ok || !payload.data) {
        setSubmitError(
          mapUploadApiError(payload?.error?.code, payload?.error?.details),
        );
        return;
      }

      const result = payload.data;
      // Scrub local preview URLs and file references immediately after completion.
      replaceIdCard(null);
      replaceSelfie(null);
      setConsentAccepted(false);

      onCompleted({
        status: result.status,
        isVerifiedByLiveProvider: result.isVerifiedByLiveProvider,
        provider: result.provider,
        verifiedAt: result.verifiedAt,
        expiresAt: result.expiresAt,
        rejectionReason: result.rejectionReason,
        pendingSessionId: null,
      });
    } catch (err) {
      if (!mountedRef.current) return;
      if (err instanceof DOMException && err.name === 'AbortError') {
        setSubmitError(
          'การตรวจสอบใช้เวลานานกว่าปกติ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองส่งอีกครั้ง',
        );
      } else {
        setSubmitError(
          'ไม่สามารถเชื่อมต่อระบบตรวจสอบได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่อีกครั้ง',
        );
      }
    } finally {
      window.clearTimeout(timer);
      if (mountedRef.current) setSubmitting(false);
    }
  }

  return (
    <div className="kyc-wizard" aria-label="ขั้นตอนยืนยันตัวตนด้วยบัตรประชาชนและใบหน้า">
      {/* 3-Step Indicator */}
      <ol className="kyc-wiz-steps" aria-label="ลำดับขั้นตอนยืนยันตัวตน">
        <li
          className="kyc-wiz-step"
          data-state={step === 1 ? 'active' : idCardFile ? 'done' : 'todo'}
          aria-current={step === 1 ? 'step' : undefined}
        >
          <span className="kyc-wiz-step-num" aria-hidden="true">
            {idCardFile && step > 1 ? '✓' : '1'}
          </span>
          <span className="kyc-wiz-step-label">บัตรประชาชน</span>
        </li>
        <li
          className="kyc-wiz-step"
          data-state={step === 2 ? 'active' : selfieFile ? 'done' : 'todo'}
          aria-current={step === 2 ? 'step' : undefined}
        >
          <span className="kyc-wiz-step-num" aria-hidden="true">
            {selfieFile && step > 2 ? '✓' : '2'}
          </span>
          <span className="kyc-wiz-step-label">ภาพใบหน้า</span>
        </li>
        <li
          className="kyc-wiz-step"
          data-state={step === 3 ? 'active' : 'todo'}
          aria-current={step === 3 ? 'step' : undefined}
        >
          <span className="kyc-wiz-step-num" aria-hidden="true">
            3
          </span>
          <span className="kyc-wiz-step-label">ตรวจสอบและส่ง</span>
        </li>
      </ol>

      {/* Hidden File Inputs */}
      <input
        ref={idCardCameraInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        className="kyc-sr-only"
        aria-label="ถ่ายภาพด้านหน้าบัตรประชาชน"
        onChange={(e) => handleIdCardFileChange(e.target.files)}
      />
      <input
        ref={idCardGalleryInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="kyc-sr-only"
        aria-label="เลือกรูปด้านหน้าบัตรประชาชนจากเครื่อง"
        onChange={(e) => handleIdCardFileChange(e.target.files)}
      />
      <input
        ref={selfieCameraInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="user"
        className="kyc-sr-only"
        aria-label="ถ่ายภาพใบหน้าตรงด้วยกล้องอุปกรณ์"
        onChange={(e) => handleSelfieFileChange(e.target.files)}
      />
      <input
        ref={selfieGalleryInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="kyc-sr-only"
        aria-label="เลือกรูปใบหน้าตรงจากเครื่อง"
        onChange={(e) => handleSelfieFileChange(e.target.files)}
      />

      {/* STEP 1: Front of Thai National ID Card */}
      {step === 1 && (
        <div className="kyc-wiz-panel">
          <div className="kyc-wiz-head">
            <h3>ขั้นตอนที่ 1: ภาพด้านหน้าบัตรประชาชน</h3>
            <p>ถ่ายหรืออัปโหลดภาพด้านหน้าบัตรประชาชนตัวจริงให้คมชัด (ขนาดไม่เกิน 5 MB)</p>
          </div>

          <ul className="kyc-tips-row" aria-label="คำแนะนำการถ่ายภาพบัตร">
            <li>แสงสว่างเพียงพอ</li>
            <li>เห็นขอบบัตรครบ 4 มุม</li>
            <li>ไม่มีแสงสะท้อนทับตัวอักษร</li>
          </ul>

          <div className="kyc-id-frame" data-has-image={idCardUrl ? 'true' : 'false'}>
            {idCardUrl ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={idCardUrl}
                  alt="ตัวอย่างภาพด้านหน้าบัตรประชาชนที่เลือก"
                  className="kyc-preview-img"
                />
                {idCardFile && (
                  <span className="kyc-preview-badge">
                    พร้อมส่ง · {formatFileSize(idCardFile.size)}
                  </span>
                )}
              </>
            ) : (
              <div className="kyc-id-guide" aria-hidden="true">
                <span className="kyc-corner kyc-corner-tl" />
                <span className="kyc-corner kyc-corner-tr" />
                <span className="kyc-corner kyc-corner-bl" />
                <span className="kyc-corner kyc-corner-br" />
                <div className="kyc-id-silhouette">
                  <div className="kyc-id-lines">
                    <span className="kyc-id-line kyc-id-line-lg" />
                    <span className="kyc-id-line kyc-id-line-md" />
                    <span className="kyc-id-line kyc-id-line-sm" />
                  </div>
                  <div className="kyc-id-photo-box">
                    <svg viewBox="0 0 36 44" fill="none" width="32" height="38">
                      <circle cx="18" cy="14" r="7" fill="currentColor" opacity="0.5" />
                      <path
                        d="M7 38c1.8-6.5 5.6-9.5 11-9.5s9.2 3 11 9.5"
                        fill="currentColor"
                        opacity="0.45"
                      />
                    </svg>
                  </div>
                </div>
                <span className="kyc-guide-caption">วางบัตรประชาชนด้านหน้าให้อยู่ในกรอบ</span>
              </div>
            )}
          </div>

          {idCardError && (
            <p role="alert" className="kyc-alert kyc-alert-error">
              {idCardError}
            </p>
          )}

          {!idCardFile ? (
            <div className="kyc-wiz-btn-pair">
              <button
                type="button"
                className="kyc-btn-primary"
                onClick={() => idCardCameraInputRef.current?.click()}
              >
                <span>ถ่ายภาพบัตรประชาชน</span>
              </button>
              <button
                type="button"
                className="kyc-btn-secondary"
                onClick={() => idCardGalleryInputRef.current?.click()}
              >
                <span>เลือกรูปจากเครื่อง</span>
              </button>
            </div>
          ) : (
            <div className="kyc-wiz-btn-pair">
              <button
                type="button"
                className="kyc-btn-secondary"
                onClick={handleRetakeIdCard}
              >
                <span>ถ่ายหรือเลือกใหม่</span>
              </button>
              <button
                type="button"
                className="kyc-btn-primary"
                onClick={() => setStep(2)}
              >
                <span>ถัดไป: ถ่ายภาพใบหน้า</span>
                <Icon name="arrow" size={16} />
              </button>
            </div>
          )}
        </div>
      )}

      {/* STEP 2: Selfie & Liveness Capture */}
      {step === 2 && (
        <div className="kyc-wiz-panel">
          <div className="kyc-wiz-head">
            <h3>ขั้นตอนที่ 2: ถ่ายภาพใบหน้าตรง (Selfie)</h3>
            <p>
              มองตรงเข้ากล้องเพื่อตรวจสอบบุคคลจริงและเทียบกับภาพบนบัตร (ไม่สวมแว่นกันแดดหรือหน้ากาก)
            </p>
          </div>

          <div
            className="kyc-selfie-stage"
            data-has-image={selfieUrl ? 'true' : 'false'}
            data-camera={cameraState}
          >
            {selfieUrl ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={selfieUrl}
                  alt="ตัวอย่างภาพใบหน้าตรงที่ถ่าย"
                  className="kyc-preview-img kyc-preview-selfie"
                />
                {selfieFile && (
                  <span className="kyc-preview-badge">
                    พร้อมส่ง · {formatFileSize(selfieFile.size)}
                  </span>
                )}
              </>
            ) : cameraState === 'active' ? (
              <div className="kyc-video-wrap">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className="kyc-video-feed"
                />
                <div className="kyc-oval-overlay" aria-hidden="true">
                  <div className="kyc-oval-ring" />
                </div>
                <span className="kyc-video-caption">จัดใบหน้าให้อยู่ในกรอบวงรีแล้วกดถ่ายภาพ</span>
              </div>
            ) : (
              <div className="kyc-selfie-placeholder" aria-hidden="true">
                <div className="kyc-oval-outline">
                  <svg viewBox="0 0 64 78" fill="none" width="54" height="66">
                    <circle cx="32" cy="26" r="13" stroke="currentColor" strokeWidth="2.4" />
                    <path
                      d="M12 66c3.5-12 10.5-17.5 20-17.5S48.5 54 52 66"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>
                <span className="kyc-guide-caption">
                  {cameraState === 'starting'
                    ? 'กำลังเปิดกล้องหน้า…'
                    : 'เปิดกล้องหน้าหรือถ่ายภาพใบหน้าตรง'}
                </span>
              </div>
            )}
          </div>

          {cameraHint && !selfieUrl && (
            <p className="kyc-alert kyc-alert-info" role="status">
              {cameraHint}
            </p>
          )}

          {selfieError && (
            <p role="alert" className="kyc-alert kyc-alert-error">
              {selfieError}
            </p>
          )}

          {!selfieFile ? (
            <div className="kyc-wiz-actions-stack">
              {cameraState === 'active' ? (
                <div className="kyc-wiz-btn-pair">
                  <button
                    type="button"
                    className="kyc-btn-primary"
                    onClick={handleCaptureFromVideo}
                  >
                    <span>ถ่ายภาพใบหน้าตอนนี้</span>
                  </button>
                  <button
                    type="button"
                    className="kyc-btn-secondary"
                    onClick={() => {
                      stopCamera();
                      setCameraState('idle');
                    }}
                  >
                    <span>ปิดกล้อง</span>
                  </button>
                </div>
              ) : (
                <div className="kyc-wiz-btn-pair">
                  {cameraState !== 'fallback' ? (
                    <button
                      type="button"
                      className="kyc-btn-primary"
                      disabled={cameraState === 'starting'}
                      aria-busy={cameraState === 'starting' || undefined}
                      onClick={() => void startFrontCamera()}
                    >
                      <span>
                        {cameraState === 'starting'
                          ? 'กำลังเปิดกล้องหน้า…'
                          : 'เปิดกล้องหน้าถ่ายภาพ'}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="kyc-btn-primary"
                      onClick={() => selfieCameraInputRef.current?.click()}
                    >
                      <span>ถ่ายภาพด้วยกล้องเครื่อง</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="kyc-btn-secondary"
                    onClick={() => selfieGalleryInputRef.current?.click()}
                  >
                    <span>เลือกรูปใบหน้าจากเครื่อง</span>
                  </button>
                </div>
              )}

              <div className="kyc-wiz-footer-nav">
                <button
                  type="button"
                  className="kyc-text-btn"
                  onClick={() => {
                    stopCamera();
                    setStep(1);
                  }}
                >
                  ← กลับไปขั้นตอนบัตรประชาชน
                </button>
                {cameraState !== 'fallback' && cameraState !== 'active' && (
                  <button
                    type="button"
                    className="kyc-text-btn"
                    onClick={() => selfieCameraInputRef.current?.click()}
                  >
                    ใช้แอปกล้องเครื่องแทน
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="kyc-wiz-actions-stack">
              <div className="kyc-wiz-btn-pair">
                <button
                  type="button"
                  className="kyc-btn-secondary"
                  onClick={handleRetakeSelfie}
                >
                  <span>ถ่ายภาพใบหน้าใหม่</span>
                </button>
                <button
                  type="button"
                  className="kyc-btn-primary"
                  onClick={() => setStep(3)}
                >
                  <span>ถัดไป: ตรวจสอบและส่ง</span>
                  <Icon name="arrow" size={16} />
                </button>
              </div>
              <div className="kyc-wiz-footer-nav">
                <button
                  type="button"
                  className="kyc-text-btn"
                  onClick={() => setStep(1)}
                >
                  ← กลับไปขั้นตอนบัตรประชาชน
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* STEP 3: Review & Submit */}
      {step === 3 && (
        <div className="kyc-wiz-panel">
          <div className="kyc-wiz-head">
            <h3>ขั้นตอนที่ 3: ตรวจสอบและยืนยันส่ง</h3>
            <p>ตรวจสอบความชัดเจนของภาพทั้งสองก่อนกดส่งตรวจสอบ</p>
          </div>

          <div className="kyc-review-grid">
            <div className="kyc-review-card">
              <div className="kyc-review-thumb">
                {idCardUrl && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={idCardUrl} alt="ภาพด้านหน้าบัตรประชาชน" />
                )}
              </div>
              <div className="kyc-review-meta">
                <strong>ด้านหน้าบัตรประชาชน</strong>
                <button
                  type="button"
                  className="kyc-text-btn"
                  disabled={submitting}
                  onClick={() => setStep(1)}
                >
                  เปลี่ยนภาพ
                </button>
              </div>
            </div>

            <div className="kyc-review-card">
              <div className="kyc-review-thumb">
                {selfieUrl && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={selfieUrl} alt="ภาพใบหน้าตรง" />
                )}
              </div>
              <div className="kyc-review-meta">
                <strong>ภาพใบหน้าตรง</strong>
                <button
                  type="button"
                  className="kyc-text-btn"
                  disabled={submitting}
                  onClick={() => setStep(2)}
                >
                  เปลี่ยนภาพ
                </button>
              </div>
            </div>
          </div>

          <div className="kyc-privacy-inline">
            <Icon name="privacy" size={18} />
            <p>
              ภาพบัตรและใบหน้าจะถูกส่งเข้ารหัสเพื่อตรวจสอบเกณฑ์อายุ 20 ปีขึ้นไปและเทียบใบหน้า
              จากนั้นจะถูกลบออกจากหน่วยความจำทันทีโดยไม่จัดเก็บภาพหรือเลขบัตร 13 หลัก
            </p>
          </div>

          <label className="kyc-consent-row">
            <input
              type="checkbox"
              checked={consentAccepted}
              disabled={submitting}
              onChange={(e) => setConsentAccepted(e.target.checked)}
            />
            <span>
              ฉันยินยอมให้ตรวจสอบเอกสารและใบหน้าเพื่อยืนยันตัวตนตามนโยบายคุ้มครองข้อมูลส่วนบุคคล
            </span>
          </label>

          {submitError && (
            <p role="alert" className="kyc-alert kyc-alert-error">
              {submitError}
            </p>
          )}

          {submitting && (
            <div className="kyc-sync-banner" role="status" aria-live="polite">
              <span className="td-nav-dots td-nav-dots-dark" aria-hidden="true">
                <span className="td-nav-dot" />
                <span className="td-nav-dot" />
                <span className="td-nav-dot" />
              </span>
              <span>กำลังอ่านข้อมูลบัตรและตรวจสอบใบหน้า อาจใช้เวลาประมาณ 5–15 วินาที…</span>
            </div>
          )}

          <div className="kyc-wiz-btn-pair">
            <button
              type="button"
              className="kyc-btn-secondary"
              disabled={submitting}
              onClick={() => setStep(2)}
            >
              <span>← ย้อนกลับ</span>
            </button>
            <button
              type="button"
              className="kyc-btn-primary"
              disabled={submitting || !consentAccepted || !idCardFile || !selfieFile}
              aria-busy={submitting || undefined}
              onClick={() => void handleSubmit()}
            >
              <span>{submitting ? 'กำลังตรวจสอบตัวตน…' : 'ยืนยันและส่งตรวจตัวตน'}</span>
              {!submitting && <Icon name="arrow" size={16} />}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
