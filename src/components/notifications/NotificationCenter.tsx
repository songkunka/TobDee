'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiRequest } from '@/lib/api/client';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import {
  formatRelativeThaiTime,
  type NotificationCategory,
} from '@/modules/notifications/service';
import './notifications.css';

interface NotificationRow {
  id: string;
  category: NotificationCategory | string;
  title: string;
  body: string;
  href: string | null;
  read_at: string | null;
  created_at: string;
}

function CategoryGlyph({ category }: { category: string }) {
  switch (category) {
    case 'reward':
    case 'withdrawal':
      return (
        <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M20 8V4H5a2 2 0 0 0 0 4h16v12H5a2 2 0 0 1-2-2V6m18 6h-6v4h6" />
        </svg>
      );
    case 'quality':
    case 'appeal':
      return (
        <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 2 4 5v6q0 7 8 11 8-4 8-11V5Z" />
          <path d="M12 8v4m0 4h.01" />
        </svg>
      );
    case 'project':
      return (
        <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M9 5H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3M9 3h6v4H9zM9 14l2 2 4-4" />
        </svg>
      );
    default:
      return (
        <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
      );
  }
}

export function NotificationCenter({ userId }: { userId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [toasts, setToasts] = useState<NotificationRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const rootRef = useRef<HTMLDivElement>(null);
  const bellBtnRef = useRef<HTMLButtonElement>(null);
  const timersRef = useRef<Map<string, number>>(new Map());
  const seenIdsRef = useRef<Set<string>>(new Set());

  const dismissToast = useCallback((id: string) => {
    const existing = timersRef.current.get(id);
    if (existing) {
      window.clearTimeout(existing);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const scheduleToastDismiss = useCallback(
    (id: string) => {
      const existing = timersRef.current.get(id);
      if (existing) window.clearTimeout(existing);
      const timer = window.setTimeout(() => {
        dismissToast(id);
      }, 5000);
      timersRef.current.set(id, timer);
    },
    [dismissToast],
  );

  const enqueueToast = useCallback(
    (row: NotificationRow) => {
      setToasts((prev) => {
        if (prev.some((t) => t.id === row.id)) return prev;
        // Cap at 2 visible toasts so real-time notifications never feel intrusive.
        const next = [row, ...prev].slice(0, 2);
        return next;
      });
      scheduleToastDismiss(row.id);
    },
    [scheduleToastDismiss],
  );

  const fetchNotifications = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    const res = await apiRequest<{
      notifications: NotificationRow[];
      unreadCount: number;
    }>('/api/v1/notifications');
    if (showSpinner) setLoading(false);
    if (res.ok) {
      for (const n of res.data.notifications) {
        seenIdsRef.current.add(n.id);
      }
      setItems(res.data.notifications);
      setUnreadCount(res.data.unreadCount);
      setNowMs(Date.now());
    }
  }, []);

  // Initial load + window focus refresh
  useEffect(() => {
    void fetchNotifications(false);
    const onFocus = () => void fetchNotifications(false);
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [fetchNotifications]);

  // Supabase Realtime subscription for instant non-intrusive toast pop-ups
  useEffect(() => {
    let channel: ReturnType<ReturnType<typeof createSupabaseBrowserClient>['channel']> | null = null;
    let client: ReturnType<typeof createSupabaseBrowserClient> | null = null;
    try {
      client = createSupabaseBrowserClient();
      channel = client
        .channel(`notifications:${userId}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'notifications',
            filter: `user_id=eq.${userId}`,
          },
          (payload) => {
            const raw = payload.new as Partial<NotificationRow> | null;
            if (!raw?.id || !raw.title || !raw.body) return;
            if (seenIdsRef.current.has(raw.id)) return;
            seenIdsRef.current.add(raw.id);

            const nextRow: NotificationRow = {
              id: String(raw.id),
              category: String(raw.category ?? 'system'),
              title: String(raw.title),
              body: String(raw.body),
              href: typeof raw.href === 'string' ? raw.href : null,
              read_at: typeof raw.read_at === 'string' ? raw.read_at : null,
              created_at:
                typeof raw.created_at === 'string'
                  ? raw.created_at
                  : new Date().toISOString(),
            };

            setItems((prev) => [nextRow, ...prev].slice(0, 30));
            if (!nextRow.read_at) {
              setUnreadCount((c) => c + 1);
            }
            setNowMs(Date.now());
            enqueueToast(nextRow);
          },
        )
        .subscribe();
    } catch {
      // Gracefully degrade to focus-refresh if browser env lacks Realtime config.
    }

    const timersMap = timersRef.current;
    return () => {
      if (client && channel) {
        void client.removeChannel(channel);
      }
      for (const t of timersMap.values()) {
        window.clearTimeout(t);
      }
      timersMap.clear();
    };
  }, [userId, enqueueToast]);

  // Outside click / Escape closes popover
  useEffect(() => {
    if (!open) return;
    function onOutside(event: Event) {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        setOpen(false);
      }
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        bellBtnRef.current?.focus();
      }
    }
    document.addEventListener('pointerdown', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  async function markOneRead(row: NotificationRow) {
    if (!row.read_at) {
      const nowIso = new Date().toISOString();
      setItems((prev) =>
        prev.map((item) =>
          item.id === row.id ? { ...item, read_at: nowIso } : item,
        ),
      );
      setUnreadCount((c) => Math.max(0, c - 1));
      void apiRequest('/api/v1/notifications', {
        method: 'PATCH',
        body: JSON.stringify({ id: row.id }),
      });
    }
    dismissToast(row.id);
    setOpen(false);
    if (row.href && row.href.startsWith('/')) {
      router.push(row.href);
    }
  }

  async function markAllRead() {
    if (unreadCount === 0) return;
    const nowIso = new Date().toISOString();
    setItems((prev) => prev.map((item) => ({ ...item, read_at: item.read_at ?? nowIso })));
    setUnreadCount(0);
    await apiRequest('/api/v1/notifications', {
      method: 'PATCH',
      body: JSON.stringify({ markAll: true }),
    });
  }

  return (
    <>
      <div className="ntf-root" ref={rootRef}>
        <button
          ref={bellBtnRef}
          type="button"
          className="ntf-bell-btn"
          aria-label={
            unreadCount > 0
              ? `การแจ้งเตือน ยังไม่ได้อ่าน ${unreadCount} รายการ`
              : 'การแจ้งเตือน'
          }
          aria-expanded={open}
          aria-haspopup="dialog"
          onClick={() => {
            const next = !open;
            setOpen(next);
            if (next) void fetchNotifications(items.length === 0);
          }}
        >
          <svg
            width={19}
            height={19}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
            <path d="M13.73 21a2 2 0 0 1-3.46 0" />
          </svg>
          {unreadCount > 0 && (
            <span className="ntf-badge" aria-hidden="true">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>

        {open && (
          <div className="ntf-panel" role="dialog" aria-label="ประวัติการแจ้งเตือน">
            <div className="ntf-panel-head">
              <strong>การแจ้งเตือน</strong>
              <button
                type="button"
                className="ntf-mark-all"
                disabled={unreadCount === 0}
                onClick={() => void markAllRead()}
              >
                อ่านทั้งหมดแล้ว
              </button>
            </div>

            {loading ? (
              <div className="ntf-empty" role="status">
                กำลังโหลดการแจ้งเตือน…
              </div>
            ) : items.length === 0 ? (
              <div className="ntf-empty">
                ยังไม่มีการแจ้งเตือนใหม่ เมื่อมีความคืบหน้าของโครงการ รางวัล หรือผลการตรวจสอบ จะแสดงที่นี่ทันที
              </div>
            ) : (
              <div className="ntf-list">
                {items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="ntf-item"
                    data-unread={!item.read_at ? 'true' : 'false'}
                    onClick={() => void markOneRead(item)}
                  >
                    <span className="ntf-icon" data-cat={item.category}>
                      <CategoryGlyph category={item.category} />
                    </span>
                    <span className="ntf-body-col">
                      <span className="ntf-title">{item.title}</span>
                      <span className="ntf-body">{item.body}</span>
                      <span className="ntf-time">
                        {formatRelativeThaiTime(item.created_at, nowMs)}
                      </span>
                    </span>
                    {!item.read_at && (
                      <span className="ntf-dot" aria-label="ยังไม่ได้อ่าน" />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Subtle Real-Time Pop-up Toast Stack */}
      {toasts.length > 0 && (
        <div
          className="ntf-toast-stack"
          aria-live="polite"
          aria-label="การแจ้งเตือนใหม่"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className="ntf-toast"
              onMouseEnter={() => {
                const t = timersRef.current.get(toast.id);
                if (t) window.clearTimeout(t);
              }}
              onMouseLeave={() => scheduleToastDismiss(toast.id)}
            >
              <span className="ntf-icon" data-cat={toast.category}>
                <CategoryGlyph category={toast.category} />
              </span>
              <button
                type="button"
                className="ntf-toast-main"
                onClick={() => void markOneRead(toast)}
              >
                <span className="ntf-title">{toast.title}</span>
                <span className="ntf-body">{toast.body}</span>
              </button>
              <button
                type="button"
                className="ntf-toast-close"
                aria-label="ปิดการแจ้งเตือนนี้"
                onClick={() => dismissToast(toast.id)}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
