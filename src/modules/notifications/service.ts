import type { SupabaseClient } from "@supabase/supabase-js";

export const NOTIFICATION_CATEGORIES = [
  "reward",
  "quality",
  "appeal",
  "project",
  "withdrawal",
  "system",
] as const;

export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

export interface CreateNotificationInput {
  userId: string;
  category: NotificationCategory;
  title: string;
  body: string;
  href?: string | null;
  metadata?: Record<string, unknown>;
}

/**
 * Best-effort server notification writer using service_role adminClient.
 * Never throws or rolls back the caller's primary business transaction.
 */
export async function createNotification(
  adminClient: SupabaseClient | null,
  input: CreateNotificationInput,
): Promise<void> {
  if (!adminClient || !input.userId) return;
  try {
    await adminClient.from("notifications").insert({
      user_id: input.userId,
      category: input.category,
      title: input.title.slice(0, 140),
      body: input.body.slice(0, 400),
      href: input.href ?? null,
      metadata_json: input.metadata ?? {},
    });
  } catch {
    // Non-blocking: notifications must never break ledger or workflow mutations.
  }
}

export function formatRelativeThaiTime(
  iso: string,
  nowMs: number = Date.now(),
): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return "";
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return "เมื่อสักครู่";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} นาทีที่แล้ว`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} ชม. ที่แล้ว`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} วันที่แล้ว`;
  return new Date(ts).toLocaleDateString("th-TH", {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Bangkok",
  });
}
