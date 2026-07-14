// src/services/notification.service.ts
import { prisma } from '@/db/connection';
import { SocketService } from './socket.service';

export interface NotificationPayload {
  eventType: string;
  recipientType: 'CUSTOMER' | 'DRIVER' | 'WAREHOUSE' | 'FLEET_MANAGER';
  recipientId: string;
  shipmentId?: string;
  title: string;
  body: string;
  channel?: any;
  metadata?: any;
}

export class NotificationService {
  /**
   * Emit notification to recipient(s)
   */
  static async notify(payload: NotificationPayload) {
    try {
      const notification = await prisma.notification.create({
        data: {
          recipientId: payload.recipientId,
          shipmentId: payload.shipmentId || null,
          title: payload.title,
          body: payload.body,
        },
      });

      console.log(`[Notification] In-app notification created for user ${payload.recipientId}: ${payload.title}`);
      
      // Broadcast via socket to user's private channel
      SocketService.broadcastNotification(payload.recipientId, notification);

      return notification;
    } catch (error) {
      console.error('[Notification] Failed to create notification:', error);
    }
  }

  /**
   * Get notifications for a user
   */
  static async getForUser(userId: string) {
    return prisma.notification.findMany({
      where: { recipientId: userId },
      orderBy: { createdAt: 'desc' },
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
}
