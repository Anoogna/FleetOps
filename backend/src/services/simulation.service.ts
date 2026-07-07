// src/services/simulation.service.ts
import { Server } from 'socket.io';
import { prisma } from '@/db/connection';
import {
  broadcastLocationUpdate,
  broadcastShipmentUpdate,
  broadcastETAUpdate,
} from '@/socket/tracking.events';
import { ShipmentLifecycle } from '@/core/shipment.model';
import { NotificationService } from './notification.service';

export class SimulationEngine {
  private io: Server;
  private running = false;
  private tickInterval: any;
  private activeSimulations: Map<string, any> = new Map();

  constructor(io: Server) {
    this.io = io;
  }

  start() {
    if (this.running) return;
    this.running = true;
    console.log('[Simulation] Engine started');

    // Run simulation tick every 5 seconds
    this.tickInterval = setInterval(() => {
      this.tick();
    }, 5000);
  }

  stop() {
    this.running = false;
    if (this.tickInterval) clearInterval(this.tickInterval);
    console.log('[Simulation] Engine stopped');
  }

  /**
   * Main simulation tick
   * - Move vehicles along routes
   * - Advance shipment statuses
   * - Generate traffic delays
   * - Update ETAs
   */
  private async tick() {
    try {
      // Get all in-transit shipments
      const inTransitShipments = await prisma.shipment.findMany({
        where: { status: { in: ['ASSIGNED', 'IN_TRANSIT', 'ARRIVING'] } },
        include: {
          assignedVehicle: true,
          assignedDriver: true,
          destinationCustomer: true,
          originWarehouse: true,
          shipmentRoutes: true,
        },
      });

      for (const shipment of inTransitShipments) {
        await this.simulateShipment(shipment);
      }
    } catch (error) {
      console.error('[Simulation] Tick error:', error);
    }
  }

  /**
   * Simulate a single shipment's progress
   */
  private async simulateShipment(shipment: any) {
    const simulationKey = shipment.id;

    if (!this.activeSimulations.has(simulationKey)) {
      this.activeSimulations.set(simulationKey, {
        progress: 0,
        delayMinutes: 0,
        etaDelayAppliedMinutes: 0,
        routeStartTime: Date.now(),
      });
    }

    const sim = this.activeSimulations.get(simulationKey);

    // Advance progress and clamp to completion bounds.
    sim.progress = Math.min(sim.progress + 5, 100);

    // Random traffic delay (5% chance)
    if (Math.random() < 0.05) {
      sim.delayMinutes += 10;
    }

    // Update vehicle location (move along route if available)
    if ( shipment.assignedVehicle &&
        shipment.originWarehouse &&
        shipment.destinationCustomer
      ) {
      const newLat =
        shipment.destinationCustomer.latitude -
        (shipment.destinationCustomer.latitude -
          shipment.originWarehouse.latitude) *
          (sim.progress / 100);
      const newLon =
        shipment.destinationCustomer.longitude -
        (shipment.destinationCustomer.longitude -
          shipment.originWarehouse.longitude) *
          (sim.progress / 100);

      // Create location record
      const location = await prisma.vehicleLocation.create({
        data: {
          vehicleId: shipment.assignedVehicleId,
          driverId: shipment.assignedDriverId,
          shipmentId: shipment.id,
          latitude: newLat,
          longitude: newLon,
          speedKmph: 60,
          heading: 90,
        },
      });

      // Broadcast location update
      broadcastLocationUpdate(this.io, shipment.assignedVehicleId, location);
    }

    // Update shipment progress based on simulation
    if (sim.progress < 25 && shipment.status === 'ASSIGNED') {
      await ShipmentLifecycle.updateStatus(
        shipment.id,
        'AT_WAREHOUSE',
        {}
      );
      await NotificationService.notify({
        eventType: 'DRIVER_REACHED_WAREHOUSE',
        recipientType: 'WAREHOUSE',
        recipientId: 'warehouse-staff-123',
        shipmentId: shipment.id,
        channel: 'IN_APP',
        title: 'Driver Arrived',
        body: `Driver has arrived at warehouse for shipment ${shipment.shipmentNumber}`,
      });
    } else if (sim.progress >= 25 && sim.progress < 70 && shipment.status === 'AT_WAREHOUSE') {
      await ShipmentLifecycle.updateStatus(
        shipment.id,
        'IN_TRANSIT',
        {}
      );
      await NotificationService.notify({
        eventType: 'OUT_FOR_DELIVERY',
        recipientType: 'CUSTOMER',
        recipientId: shipment.destinationCustomerId,
        shipmentId: shipment.id,
        channel: 'IN_APP',
        title: 'Out for Delivery',
        body: `Your shipment is out for delivery`,
      });
    } else if (sim.progress >= 70 && sim.progress < 100 && shipment.status === 'IN_TRANSIT') {
      await ShipmentLifecycle.updateStatus(
        shipment.id,
        'ARRIVING',
        {}
      );
    } else if (sim.progress >= 100 && shipment.status === 'ARRIVING') {
      await ShipmentLifecycle.updateStatus(
        shipment.id,
        'DELIVERED',
        {}
      );
      this.activeSimulations.delete(simulationKey);

      // Free up vehicle and driver
      if (shipment.assignedVehicleId) {
        await prisma.vehicle.update({
          where: { id: shipment.assignedVehicleId },
          data: { status: 'AVAILABLE' },
        });
      }
      if (shipment.assignedDriverId) {
        await prisma.driver.update({
          where: { id: shipment.assignedDriverId },
          data: { status: 'AVAILABLE' },
        });
      }

      await NotificationService.notify({
        eventType: 'DELIVERED',
        recipientType: 'CUSTOMER',
        recipientId: shipment.destinationCustomerId,
        shipmentId: shipment.id,
        channel: 'IN_APP',
        title: 'Delivered',
        body: `Your shipment has been delivered`,
      });

      console.log(`[Simulation] Shipment ${shipment.shipmentNumber} delivered`);
    }

    // Handle delays
    const delayDelta = sim.delayMinutes - sim.etaDelayAppliedMinutes;
    if (delayDelta > 0 && (shipment.status === 'IN_TRANSIT' || shipment.status === 'ARRIVING')) {
      if (shipment.eta) {
        const newEta = new Date(
          shipment.eta.getTime() + delayDelta * 60000
        );

        await prisma.shipment.update({
          where: { id: shipment.id },
          data: { eta: newEta },
        });

        broadcastETAUpdate(this.io, shipment.id, newEta);
      }

      sim.etaDelayAppliedMinutes = sim.delayMinutes;

      await NotificationService.notify({
        eventType: 'TRAFFIC_DELAY',
        recipientType: 'CUSTOMER',
        recipientId: shipment.destinationCustomerId,
        shipmentId: shipment.id,
        channel: 'IN_APP',
        title: 'Delivery Delayed',
        body: `Your delivery has been delayed by ${sim.delayMinutes} minutes due to traffic`,
      });
    }

    // Broadcast latest persisted shipment values instead of stale in-memory include data.
    const latestShipment = await prisma.shipment.findUnique({
      where: { id: shipment.id },
      select: {
        status: true,
        eta: true,
        assignedDriverId: true,
        updatedAt: true,
      },
    });

    if (latestShipment) {
      broadcastShipmentUpdate(this.io, shipment.id, latestShipment);
    }
  }
}
