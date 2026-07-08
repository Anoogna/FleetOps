// src/socket/tracking.events.ts
import { Server } from 'socket.io';
import { prisma } from '@/db/connection';

export function setupTrackingEvents(io: Server) {
  const trackingNamespace = io.of('/tracking');

  trackingNamespace.on('connection', (socket) => {
    console.log(`[Socket] Client connected: ${socket.id}`);

    /**
     * Subscribe to shipment updates
     */
    socket.on('subscribe:shipment', async (shipmentId: string) => {
      const room = `shipment:${shipmentId}`;
      socket.join(room);
      console.log(`[Socket] Client subscribed to ${room}`);

      // Send current shipment state
      const shipment = await prisma.shipment.findUnique({
        where: { id: shipmentId },
        include: {
          assignedDriver: true,
          assignedVehicle: true,
          destinationCustomer: true,
        },
      });

      socket.emit('shipment:state', shipment);
    });

    /**
     * Subscribe to vehicle tracking
     */
    socket.on('subscribe:vehicle', (vehicleId: string) => {
      const room = `vehicle:${vehicleId}`;
      socket.join(room);
      console.log(`[Socket] Client subscribed to ${room}`);
    });

    socket.on('disconnect', () => {
      console.log(`[Socket] Client disconnected: ${socket.id}`);
    });
  });

  return trackingNamespace;
}

/**
 * Broadcast vehicle location update
 */
export function broadcastLocationUpdate(
  io: Server,
  vehicleId: string,
  location: any
) {
  io.of('/tracking').to(`vehicle:${vehicleId}`).emit('vehicle:location', {
    vehicleId,
    latitude: location.latitude,
    longitude: location.longitude,
    speed: location.speedKmph,
    heading: location.heading,
    recordedAt: location.recordedAt,
  });
}

/**
 * Broadcast shipment status change
 */
export function broadcastShipmentUpdate(
  io: Server,
  shipmentId: string,
  shipment: any
) {
  io.of('/tracking').to(`shipment:${shipmentId}`).emit('shipment:updated', {
    id: shipmentId,
    status: shipment.status,
    eta: shipment.eta,
    assignedDriverId: shipment.assignedDriverId,
    assignedVehicleId: shipment.assignedVehicleId,
    updatedAt: shipment.updatedAt,
  });
}

/**
 * Broadcast ETA update
 */
export function broadcastETAUpdate(
  io: Server,
  shipmentId: string,
  eta: Date
) {
  io.of('/tracking').to(`shipment:${shipmentId}`).emit('eta:updated', {
    shipmentId,
    eta,
    updatedAt: new Date(),
  });
}

/**
 * Broadcast driver unavailable notification
 */
export function broadcastDriverUnavailable(
  io: Server,
  driverId: string,
  reason: string
) {
  io.of('/tracking').emit('driver:unavailable', {
    driverId,
    reason,
    timestamp: new Date(),
  });
}
