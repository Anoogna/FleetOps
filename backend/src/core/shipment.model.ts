// src/core/shipment.model.ts
import { prisma } from '@/db/connection';
import { ShipmentStatus } from '@prisma/client';
import { SocketService } from '../services/socket.service';
import { NotificationService } from '../services/notification.service';

export class ShipmentLifecycle {
  static readonly TRANSITIONS: Record<ShipmentStatus, ShipmentStatus[]> = {
    PENDING: ['ASSIGNED', 'CANCELLED'],
    ASSIGNED: ['ACCEPTED', 'CANCELLED', 'PENDING'],
    ACCEPTED: ['AT_WAREHOUSE', 'CANCELLED'],
    AT_WAREHOUSE: ['IN_TRANSIT', 'DELAYED'],
    IN_TRANSIT: ['ARRIVING', 'DELAYED'],
    ARRIVING: ['DELIVERED', 'DELAYED'],
    DELIVERED: [],
    CANCELLED: [],
    DELAYED: ['IN_TRANSIT', 'ASSIGNED'],
  };

  static isValidTransition(from: ShipmentStatus, to: ShipmentStatus): boolean {
    return this.TRANSITIONS[from]?.includes(to) ?? false;
  }

  static async updateStatus(
    shipmentId: string,
    newStatus: ShipmentStatus,
    payload?: Record<string, any>,
    additionalData?: Record<string, any>
  ) {
    const shipment = await prisma.shipment.findUnique({
      where: { id: shipmentId },
    });

    if (!shipment) throw new Error('Shipment not found');

    if (!this.isValidTransition(shipment.status, newStatus)) {
      throw new Error(
        `Invalid transition from ${shipment.status} to ${newStatus}`
      );
    }

    // Update shipment status
    const updated = await prisma.shipment.update({
      where: { id: shipmentId },
      data: { status: newStatus, updatedAt: new Date(), ...additionalData },
      include: {
        destinationCustomer: { include: { user: true } },
        assignedDriver: { include: { user: true } },
      },
    });

    // Create audit event
    await prisma.shipmentEvent.create({
      data: {
        shipmentId,
        eventType: newStatus.toString(),
        eventSource: payload?.eventSource || 'SYSTEM',
        eventPayload: payload || {},
        occurredAt: new Date(),
      },
    });

    // Broadcast update via Socket.IO
    SocketService.broadcastShipmentUpdate(shipmentId, {
      id: shipmentId,
      status: newStatus,
      updatedAt: updated.updatedAt,
      assignedDriverId: updated.assignedDriverId,
    });
    SocketService.broadcastShipmentListUpdate();

    // Centralized Notifications
    const warehouseStaffUser = await prisma.user.findFirst({
      where: { role: 'WAREHOUSE_MANAGER' },
    });
    const managerId = warehouseStaffUser?.id || updated.createdBy || 'system';

    try {
      if (newStatus === 'ASSIGNED') {
        if (updated.assignedDriver?.userId) {
          await NotificationService.notify({
            eventType: 'DRIVER_ASSIGNED',
            recipientType: 'DRIVER',
            recipientId: updated.assignedDriver.userId,
            shipmentId: updated.id,
            channel: 'IN_APP',
            title: 'New Shipment Assigned',
            body: `You have been assigned shipment ${updated.shipmentNumber}`,
          });
        }
        if (updated.destinationCustomer?.userId) {
          await NotificationService.notify({
            eventType: 'DRIVER_ASSIGNED',
            recipientType: 'CUSTOMER',
            recipientId: updated.destinationCustomer.userId,
            shipmentId: updated.id,
            channel: 'IN_APP',
            title: 'Courier Assigned',
            body: `A courier has been matched to your shipment ${updated.shipmentNumber}.`,
          });
        }
      } else if (newStatus === 'ACCEPTED') {
        if (updated.destinationCustomer?.userId) {
          await NotificationService.notify({
            eventType: 'DRIVER_ACCEPTED',
            recipientType: 'CUSTOMER',
            recipientId: updated.destinationCustomer.userId,
            shipmentId: updated.id,
            channel: 'IN_APP',
            title: 'Delivery Confirmed',
            body: `Driver has accepted delivery for shipment ${updated.shipmentNumber}.`,
          });
        }
      } else if (newStatus === 'AT_WAREHOUSE') {
        await NotificationService.notify({
          eventType: 'DRIVER_REACHED_WAREHOUSE',
          recipientType: 'WAREHOUSE',
          recipientId: managerId,
          shipmentId: updated.id,
          channel: 'IN_APP',
          title: 'Driver Arrived',
          body: `Driver has arrived at warehouse for shipment ${updated.shipmentNumber}`,
        });
        if (updated.destinationCustomer?.userId) {
          await NotificationService.notify({
            eventType: 'DRIVER_REACHED_WAREHOUSE',
            recipientType: 'CUSTOMER',
            recipientId: updated.destinationCustomer.userId,
            shipmentId: updated.id,
            channel: 'IN_APP',
            title: 'Courier at Warehouse',
            body: `Courier has arrived at the warehouse and is loading package ${updated.shipmentNumber}.`,
          });
        }
      } else if (newStatus === 'IN_TRANSIT') {
        if (updated.destinationCustomer?.userId) {
          await NotificationService.notify({
            eventType: 'OUT_FOR_DELIVERY',
            recipientType: 'CUSTOMER',
            recipientId: updated.destinationCustomer.userId,
            shipmentId: updated.id,
            channel: 'IN_APP',
            title: 'Out for Delivery',
            body: `Your shipment ${updated.shipmentNumber} is out for delivery.`,
          });
        }
      } else if (newStatus === 'ARRIVING') {
        if (updated.destinationCustomer?.userId) {
          await NotificationService.notify({
            eventType: 'ARRIVING',
            recipientType: 'CUSTOMER',
            recipientId: updated.destinationCustomer.userId,
            shipmentId: updated.id,
            channel: 'IN_APP',
            title: 'Arriving Soon',
            body: `Courier is in your nearby zone and will arrive shortly with shipment ${updated.shipmentNumber}.`,
          });
        }
      } else if (newStatus === 'DELIVERED') {
        if (updated.destinationCustomer?.userId) {
          await NotificationService.notify({
            eventType: 'DELIVERED',
            recipientType: 'CUSTOMER',
            recipientId: updated.destinationCustomer.userId,
            shipmentId: updated.id,
            channel: 'IN_APP',
            title: 'Package Delivered!',
            body: `Your shipment ${updated.shipmentNumber} has reached its destination and was successfully delivered.`,
          });
        }
        await NotificationService.notify({
          eventType: 'DELIVERED',
          recipientType: 'WAREHOUSE',
          recipientId: managerId,
          shipmentId: updated.id,
          channel: 'IN_APP',
          title: 'Delivery Completed',
          body: `Shipment ${updated.shipmentNumber} has reached the destination and is marked as DELIVERED.`,
        });
      } else if (newStatus === 'DELAYED') {
        if (updated.destinationCustomer?.userId) {
          await NotificationService.notify({
            eventType: 'TRAFFIC_DELAY',
            recipientType: 'CUSTOMER',
            recipientId: updated.destinationCustomer.userId,
            shipmentId: updated.id,
            channel: 'IN_APP',
            title: 'Delivery Delayed',
            body: `Your delivery ${updated.shipmentNumber} has been delayed due to traffic.`,
          });
        }
      }
    } catch (notifErr) {
      console.error('[ShipmentLifecycle] Notification error:', notifErr);
    }

    return updated;
  }

  static async calculateETA(shipmentId: string) {
    const shipment = await prisma.shipment.findUnique({
      where: { id: shipmentId },
      include: {
        shipmentRoute: true,
      },
    });

    if (!shipment || !shipment.shipmentRoute) return null;

    const route = shipment.shipmentRoute;
    if (!route.durationMinutes) return null;

    const eta = new Date();
    eta.setMinutes(eta.getMinutes() + route.durationMinutes);

    await prisma.shipment.update({
      where: { id: shipmentId },
      data: { eta },
    });

    return eta;
  }
}
