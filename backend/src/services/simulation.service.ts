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
import { ShipmentStatus } from '@prisma/client';

export class SimulationEngine {
  private io: Server;
  private running = false;
  private tickInterval: any;
  private activeSimulations: Map<string, any> = new Map();

  static instance: SimulationEngine | null = null;

  constructor(io: Server) {
    this.io = io;
    SimulationEngine.instance = this;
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

  public getOrCreateSimulation(shipmentId: string) {
    if (!this.activeSimulations.has(shipmentId)) {
      this.activeSimulations.set(shipmentId, {
        progress: 0,
        delayMinutes: 0,
        etaDelayAppliedMinutes: 0,
        routeStartTime: Date.now(),
        auto: true, // Default to auto simulation
      });
    }
    return this.activeSimulations.get(shipmentId);
  }

  public setAutoMode(shipmentId: string, auto: boolean) {
    const sim = this.getOrCreateSimulation(shipmentId);
    sim.auto = auto;
    console.log(`[Simulation] Set auto mode to ${auto} for shipment ${shipmentId}`);
  }

  public async triggerManualStep(shipmentId: string, progressDelta: number = 10) {
    const sim = this.getOrCreateSimulation(shipmentId);
    sim.progress = Math.min(sim.progress + progressDelta, 100);
    console.log(`[Simulation] Manual step (+${progressDelta}%) trigger. Current progress: ${sim.progress}%`);
    await this.runSingleSimulation(shipmentId, true);
  }

  public async triggerTrafficDelay(shipmentId: string, delayMinutes: number = 10) {
    const sim = this.getOrCreateSimulation(shipmentId);
    sim.delayMinutes += delayMinutes;
    console.log(`[Simulation] Manual traffic delay (+${delayMinutes} min) trigger. Total delay: ${sim.delayMinutes} min`);
    await this.runSingleSimulation(shipmentId, true);
  }

  public resetSimulation(shipmentId: string) {
    this.activeSimulations.delete(shipmentId);
    console.log(`[Simulation] Reset simulation state for shipment ${shipmentId}`);
  }

  private async runSingleSimulation(shipmentId: string, isManualTick: boolean = false) {
    const shipment = await prisma.shipment.findUnique({
      where: { id: shipmentId },
      include: {
        assignedVehicle: true,
        assignedDriver: true,
        destinationCustomer: true,
        originWarehouse: true,
        shipmentRoutes: true,
      },
    });
    if (shipment) {
      await this.simulateShipment(shipment, isManualTick);
    }
  }

  /**
   * Main simulation tick
   * - Move vehicles along routes (only if auto is enabled)
   */
  private async tick() {
    try {
      // Get all in-transit shipments
      const inTransitShipments = await prisma.shipment.findMany({
        where: { status: { in: ['IN_TRANSIT', 'ARRIVING'] } },
        include: {
          assignedVehicle: true,
          assignedDriver: true,
          destinationCustomer: true,
          originWarehouse: true,
          shipmentRoutes: true,
        },
      });

      for (const shipment of inTransitShipments) {
        const sim = this.getOrCreateSimulation(shipment.id);
        if (sim.auto) {
          await this.simulateShipment(shipment, false);
        }
      }
    } catch (error) {
      console.error('[Simulation] Tick error:', error);
    }
  }

  /**
   * Simulate a single shipment's progress
   */
  private async simulateShipment(shipment: any, isManualTick: boolean = false) {
    const simulationKey = shipment.id;
    const sim = this.getOrCreateSimulation(simulationKey);

    // Advance progress automatically only on auto-ticks
    if (!isManualTick) {
      sim.progress = Math.min(sim.progress + 5, 100);

      // Random traffic delay (5% chance)
      if (Math.random() < 0.05) {
        sim.delayMinutes += 10;
      }
    }

    // Update vehicle location (move along route geometry if available)
    if (
      shipment.assignedVehicle &&
      shipment.originWarehouse &&
      shipment.destinationCustomer
    ) {
      let newLat = shipment.destinationCustomer.latitude;
      let newLon = shipment.destinationCustomer.longitude;

      const route = shipment.shipmentRoutes && shipment.shipmentRoutes[0];
      if (route && route.routeGeometry) {
        const geom = route.routeGeometry as any;
        if (geom.coordinates && Array.isArray(geom.coordinates) && geom.coordinates.length > 0) {
          const coords = geom.coordinates;
          // Map progress (0-100) to coordinates index
          const idx = Math.floor((coords.length - 1) * (sim.progress / 100));
          const point = coords[idx]; // point is [lng, lat]
          if (point && point.length >= 2) {
            newLon = point[0];
            newLat = point[1];
          }
        }
      } else {
        // Linear fallback
        newLat =
          shipment.destinationCustomer.latitude -
          (shipment.destinationCustomer.latitude -
            shipment.originWarehouse.latitude) *
            (sim.progress / 100);
        newLon =
          shipment.destinationCustomer.longitude -
          (shipment.destinationCustomer.longitude -
            shipment.originWarehouse.longitude) *
            (sim.progress / 100);
      }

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

    // Resolve an existing Warehouse Staff to notify, otherwise use the shipment creator
    const warehouseStaffUser = await prisma.user.findFirst({
      where: { role: 'WAREHOUSE_MANAGER' },
    });
    const managerId = warehouseStaffUser?.id || shipment.createdBy || 'system';

    // Update shipment status based on progress
    if (sim.progress < 25 && shipment.status === 'ASSIGNED') {
      await ShipmentLifecycle.updateStatus(shipment.id, 'AT_WAREHOUSE', {});
      await NotificationService.notify({
        eventType: 'DRIVER_REACHED_WAREHOUSE',
        recipientType: 'WAREHOUSE',
        recipientId: managerId,
        shipmentId: shipment.id,
        channel: 'IN_APP',
        title: 'Driver Arrived',
        body: `Driver has arrived at warehouse for shipment ${shipment.shipmentNumber}`,
      });
    } else if (
      sim.progress >= 25 &&
      sim.progress < 70 &&
      shipment.status === 'AT_WAREHOUSE'
    ) {
      await ShipmentLifecycle.updateStatus(shipment.id, 'IN_TRANSIT', {});
      await NotificationService.notify({
        eventType: 'OUT_FOR_DELIVERY',
        recipientType: 'CUSTOMER',
        recipientId: shipment.destinationCustomerId,
        shipmentId: shipment.id,
        channel: 'IN_APP',
        title: 'Out for Delivery',
        body: `Your shipment is out for delivery`,
      });
    } else if (
      sim.progress >= 70 &&
      sim.progress < 100 &&
      shipment.status === 'IN_TRANSIT'
    ) {
      await ShipmentLifecycle.updateStatus(shipment.id, 'ARRIVING', {});
    } else if (sim.progress >= 100 && shipment.status === 'ARRIVING') {
      await ShipmentLifecycle.updateStatus(shipment.id, 'DELIVERED', {});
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
    if (
      delayDelta > 0 &&
      (shipment.status === 'IN_TRANSIT' || shipment.status === 'ARRIVING')
    ) {
      if (shipment.eta) {
        const newEta = new Date(shipment.eta.getTime() + delayDelta * 60000);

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

    // Broadcast latest persisted shipment values instead of stale in-memory include data
    const latestShipment = await prisma.shipment.findUnique({
      where: { id: shipment.id },
      select: {
        status: true,
        eta: true,
        assignedDriverId: true,
        assignedVehicleId: true,
        updatedAt: true,
      },
    });

    if (latestShipment) {
      broadcastShipmentUpdate(this.io, shipment.id, latestShipment);
    }
  }
}
