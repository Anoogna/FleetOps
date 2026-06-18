// src/core/shipment.model.ts
import { prisma } from '@/db/connection';
import { ShipmentStatus } from '@prisma/client';

export class ShipmentLifecycle {
  static readonly TRANSITIONS: Record<ShipmentStatus, ShipmentStatus[]> = {
    PENDING: ['ASSIGNED', 'CANCELLED'],
    ASSIGNED: ['AT_WAREHOUSE', 'CANCELLED'],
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
    payload?: Record<string, any>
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
      data: { status: newStatus, updatedAt: new Date() },
    });

    // Create audit event
    await prisma.shipmentEvent.create({
      data: {
        shipmentId,
        eventType: newStatus.toString(),
        eventSource: 'SYSTEM',
        eventPayload: payload || {},
        occurredAt: new Date(),
      },
    });

    return updated;
  }

  static async calculateETA(shipmentId: string) {
    const shipment = await prisma.shipment.findUnique({
      where: { id: shipmentId },
      include: {
        shipmentRoutes: true,
        assignedVehicle: true,
      },
    });

    if (!shipment || !shipment.shipmentRoutes.length) return null;

    const route = shipment.shipmentRoutes[0];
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
