export type NotificationChannel = "in_app" | "email" | "sms";

export interface NotificationMessage {
  userId: string;
  channel: NotificationChannel;
  templateKey: string;
  payload: Record<string, string | number | boolean | null>;
}

export interface NotificationResult {
  messageId: string;
  delivered: boolean;
  /**
   * Timestamp when the notification was actually sent/delivered.
   * Critical for Architecture v2 Appeal Window: starts at `rejected_notified_at`.
   */
  sentAt: string;
  isMock: boolean;
}

export interface NotificationProvider {
  readonly providerName: string;
  readonly isMock: boolean;

  send(message: NotificationMessage): Promise<NotificationResult>;
}
