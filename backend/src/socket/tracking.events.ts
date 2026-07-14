// src/socket/tracking.events.ts
import { Server } from 'socket.io';
import { prisma } from '@/db/connection';

export function setupTrackingEvents(io: Server) {
  const trackingNamespace = io.of('/tracking');

  trackingNamespace.on('connection', (socket) => {
    console.log(`[Socket] Client connected: ${socket.id}`);

    /**
     * Subscribe to shipment updates (receives status, ETA, and coordinates)
     */
    socket.on('subscribe:shipment', async (shipmentId: string) => {
      const room = `shipment:${shipmentId}`;
      socket.join(room);
      console.log(`[Socket] Client subscribed to ${room}`);

      // Send initial shipment state
      const shipment = await prisma.shipment.findUnique({
        where: { id: shipmentId },
        include: {
          assignedDriver: { include: { user: true } },
          destinationCustomer: { include: { user: true } },
          originWarehouse: true,
        },
      });

      socket.emit('shipment:state', shipment);
    });

    /**
     * Subscribe to user updates (private notification channel)
     */
    socket.on('subscribe:user', (userId: string) => {
      if (!userId) return;
      const room = `user:${userId}`;
      socket.join(room);
      console.log(`[Socket] User ${userId} joined room ${room}`);
    });

    /**
     * Listen to driver location tracking event via Socket.IO
     */
    socket.on('driver:location', async (data: { driverId: string; latitude: number; longitude: number; shipmentId?: string }) => {
      const { driverId, latitude, longitude, shipmentId } = data;
      if (!driverId || latitude === undefined || longitude === undefined) return;

      try {
        // Update driver's last seen position and coordinates in the database
        await prisma.driver.update({
          where: { id: driverId },
          data: {
            currentLatitude: latitude,
            currentLongitude: longitude,
            lastSeenAt: new Date(),
          },
        });

        console.log(`[Socket] Driver ${driverId} location updated to: [${latitude}, ${longitude}]`);

        // If the driver is assigned to an active shipment, record history and broadcast update
        if (shipmentId) {
          const location = await prisma.vehicleLocation.create({
            data: {
              driverId,
              shipmentId,
              latitude,
              longitude,
            },
          });

          // Broadcast location to all clients tracking this shipment
          broadcastLocationUpdate(io, shipmentId, location);
        }
      } catch (err) {
        console.error('[Socket] Error handling driver:location event:', err);
      }
    });

    socket.on('disconnect', () => {
      console.log(`[Socket] Client disconnected: ${socket.id}`);
    });
  });

  return trackingNamespace;
}

/**
 * Broadcast vehicle location update directly to shipment room
 */
export function broadcastLocationUpdate(
  io: Server,
  shipmentId: string,
  location: any
) {
  io.of('/tracking').to(`shipment:${shipmentId}`).emit('vehicle:location', {
    shipmentId,
    latitude: location.latitude,
    longitude: location.longitude,
    recordedAt: location.recordedAt,
  });
}

/**
 * Broadcast shipment status change to shipment room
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
    updatedAt: shipment.updatedAt,
    progress: shipment.progress ?? 0,
  });
}

/**
 * Broadcast ETA update to shipment room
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
