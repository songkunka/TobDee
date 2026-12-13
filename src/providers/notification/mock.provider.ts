import crypto from "node:crypto";
import type {
  NotificationMessage,
  NotificationProvider,
  NotificationResult,
} from "./interface";

export class MockNotificationProvider implements NotificationProvider {
  readonly providerName = "mock_notification";
  readonly isMock = true;
  public readonly sentMessages: Array<{
    message: NotificationMessage;
    result: NotificationResult;
  }> = [];

  async send(message: NotificationMessage): Promise<NotificationResult> {
    const result: NotificationResult = {
      messageId: `mock-noti-${crypto.randomUUID()}`,
      delivered: true,
      sentAt: new Date().toISOString(),
      isMock: true,
    };

    this.sentMessages.push({ message, result });
    return result;
  }
}
