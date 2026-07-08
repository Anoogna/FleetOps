// src/services/notification.service.ts
import { prisma } from '@/db/connection';
import { NotificationChannel } from '@prisma/client';

export interface NotificationPayload {
  eventType: string;
  recipientType: 'CUSTOMER' | 'DRIVER' | 'WAREHOUSE' | 'FLEET_MANAGER';
  recipientId: string;
  shipmentId?: string;
  channel?: NotificationChannel;
  title: string;
  body: string;
  metadata?: Record<string, any>;
}

export class NotificationService {
  /**
   * Emit notification to recipient(s)
   */
  static async notify(payload: NotificationPayload) {
    const channels: NotificationChannel[] = payload.channel ? [payload.channel] : [NotificationChannel.IN_APP];

    for (const channel of channels) {
      const notification = await prisma.notification.create({
        data: {
          eventType: payload.eventType,
          recipientType: payload.recipientType,
          recipientId: payload.recipientId,
          shipmentId: payload.shipmentId,
          channel,
          title: payload.title,
          body: payload.body,
          metadata: payload.metadata || {},
          status: 'PENDING',
        },
      });

      // Async dispatch to channel handlers
      this.dispatchToChannel(channel, notification);
    }
  }

  /**
   * Send to email via abstracted provider
   */
  private static async sendEmail(title: string, body: string, email: string) {
    console.log(`[Email] To: ${email}, Subject: ${title}`);
    // TODO: Integrate SendGrid or similar
    // For MVP, just log
  }

  /**
   * Send to SMS via abstracted provider
   */
  private static async sendSMS(body: string, phone: string) {
    console.log(`[SMS] To: ${phone}, Body: ${body}`);
    // TODO: Integrate Twilio or similar
  }

  /**
   * Send push notification
   */
  private static async sendPush(title: string, body: string, userId: string) {
    console.log(`[Push] To: ${userId}, Title: ${title}`);
    // TODO: Firebase Cloud Messaging
  }

  /**
   * Route notification to appropriate channel handler
   */
  private static async dispatchToChannel(
    channel: NotificationChannel,
    notification: any
  ) {
    const user = await prisma.user.findUnique({
      where: { id: notification.recipientId },
    });

    if (!user) return;

    switch (channel) {
      case 'EMAIL':
        await this.sendEmail(notification.title, notification.body, user.email);
        break;
      case 'SMS':
        if (user.phone)
          await this.sendSMS(notification.body, user.phone);
        break;
      case 'PUSH':
        await this.sendPush(notification.title, notification.body, user.id);
        break;
      case 'IN_APP':
        // IN_APP notifications are ready to read via API
        console.log(`[InApp] Notification created for user ${user.id}`);
        break;
    }

    // Update status after dispatch
    await prisma.notification.update({
      where: { id: notification.id },
      data: { status: 'SENT', sentAt: new Date() },
    });
  }

  /**
   * Mark notification as read
   */
  static async markAsRead(notificationId: string) {
    return prisma.notification.update({
      where: { id: notificationId },
      data: { readAt: new Date() },
    });
  }

  /**
   * Get unread notifications for user
   */
  static async getUnread(userId: string) {
    return prisma.notification.findMany({
      where: {
        recipientId: userId,
        readAt: null,
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }
}
