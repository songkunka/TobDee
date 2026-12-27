'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { UserAvatar } from '@/components/ui/UserAvatar';

interface AvatarUploaderProps {
  seed: string;
  displayName: string;
  initialAvatarUrl: string | null;
}

const MAX_RAW_SIZE = 5 * 1024 * 1024; // 5 MB raw file before client resize

async function cropAndCompressToSquare(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file);
  try {
    const size = 256;
    const minSide = Math.min(bitmap.width, bitmap.height);
    const sx = Math.floor((bitmap.width - minSide) / 2);
    const sy = Math.floor((bitmap.height - minSide) / 2);

    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;

    ctx.drawImage(bitmap, sx, sy, minSide, minSide, 0, 0, size, size);

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(
        (b) => {
          if (b) resolve(b);
          else canvas.toBlob(resolve, 'image/jpeg', 0.88);
        },
        'image/webp',
        0.88,
      );
    });
    if (!blob) return file;
    const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
    return new File([blob], `avatar.${ext}`, { type: blob.type });
  } finally {
    bitmap.close();
  }
}

export function AvatarUploader({
  seed,
  displayName,
  initialAvatarUrl,
}: AvatarUploaderProps) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(initialAvatarUrl);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const raw = event.target.files?.[0];
    event.target.value = '';
    if (!raw || busy) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(raw.type)) {
      setError('รองรับเฉพาะไฟล์รูปภาพ JPG, PNG หรือ WebP');
      return;
    }
    if (raw.size > MAX_RAW_SIZE) {
      setError('ไฟล์รูปภาพต้องมีขนาดไม่เกิน 5 MB');
      return;
    }

    setBusy(true);
    setError('');
    try {
      const processed = await cropAndCompressToSquare(raw);
      const formData = new FormData();
      formData.append('file', processed);

      const res = await fetch('/api/v1/profile/avatar', {
        method: 'POST',
        body: formData,
      });
      const json = (await res.json().catch(() => null)) as
        | { ok?: boolean; data?: { avatarUrl?: string | null } }
        | null;

      if (!res.ok || !json?.ok || !json.data?.avatarUrl) {
        setError('ไม่สามารถอัปโหลดรูปโปรไฟล์ได้ กรุณาลองใหม่อีกครั้ง');
        setBusy(false);
        return;
      }

      setAvatarUrl(json.data.avatarUrl);
      router.refresh();
    } catch {
      setError('ไม่สามารถประมวลผลรูปภาพได้ กรุณาลองเลือกไฟล์อื่น');
    } finally {
      setBusy(false);
    }
  }

  async function handleRemove() {
    if (busy || !avatarUrl) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/v1/profile/avatar', { method: 'DELETE' });
      if (!res.ok) {
        setError('ไม่สามารถลบรูปโปรไฟล์ได้ กรุณาลองใหม่อีกครั้ง');
        return;
      }
      setAvatarUrl(null);
      router.refresh();
    } catch {
      setError('ไม่สามารถเชื่อมต่อได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="pf-avatar-wrap">
      <div className="pf-avatar-slot">
        <button
          type="button"
          className="pf-avatar-trigger"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          aria-label={avatarUrl ? 'เปลี่ยนรูปโปรไฟล์' : 'อัปโหลดรูปโปรไฟล์'}
          title={avatarUrl ? 'เปลี่ยนรูปโปรไฟล์' : 'อัปโหลดรูปโปรไฟล์'}
        >
          <span className="pf-avatar-frame" aria-hidden="true">
            <UserAvatar
              seed={seed}
              name={displayName}
              src={avatarUrl}
              size="100%"
              decorative
              className="pf-avatar-img"
            />
          </span>
          <span className="pf-avatar-cam" aria-hidden="true">
            {busy ? (
              <span className="pf-avatar-spinner" />
            ) : (
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3Z" />
                <circle cx="12" cy="13" r="3.5" />
              </svg>
            )}
          </span>
        </button>

        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          onChange={handleFileChange}
        />
      </div>

      {avatarUrl && !busy && (
        <button
          type="button"
          className="pf-avatar-remove"
          onClick={handleRemove}
        >
          ลบรูป
        </button>
      )}

      {error && (
        <p role="alert" className="pf-avatar-error">
          {error}
        </p>
      )}
    </div>
  );
}
