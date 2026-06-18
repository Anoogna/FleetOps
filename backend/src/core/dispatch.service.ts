// src/core/dispatch.service.ts
import { prisma } from '@/db/connection';
import { ShipmentLifecycle } from './shipment.model';

export class DispatchService {
  /**
   * Find the nearest available driver for a shipment
   * Uses Haversine formula for distance calculation
   */
  static async findNearestAvailableDriver(
    shipmentId: string,
    latitude: number,
    longitude: number,
    radiusKm: number = 50
  ) {
    const shipment = await prisma.shipment.findUnique({
      where: { id: shipmentId },
      include: { assignedVehicle: true },
    });

    if (!shipment) throw new Error('Shipment not found');

    // Find available drivers within radius
    const drivers = await prisma.driver.findMany({
      where: {
        status: 'AVAILABLE',
        currentLatitude: { not: null },
        currentLongitude: { not: null },
      },
      include: { user: true },
    });

    // Calculate distances
    const nearby = drivers
      .map((driver) => ({
        driver,
        distance: this.haversineDistance(
          latitude,
          longitude,
          driver.currentLatitude!,
          driver.currentLongitude!
        ),
      }))
      .filter((d) => d.distance <= radiusKm)
      .sort((a, b) => a.distance - b.distance);

    return nearby[0]?.driver || null;
  }

  /**
   * Auto-assign driver to shipment
   */
  static async autoDispatch(shipmentId: string) {
    const shipment = await prisma.shipment.findUnique({
      where: { id: shipmentId },
      include: { originWarehouse: true },
    });

    if (!shipment) throw new Error('Shipment not found');

    const driver = await this.findNearestAvailableDriver(
      shipmentId,
      shipment.originWarehouse.latitude,
      shipment.originWarehouse.longitude
    );

    if (!driver) {
      console.log(
        `[Dispatch] No available driver for shipment ${shipmentId}`
      );
      return null;
    }

    // Get available vehicle
    const vehicle = await prisma.vehicle.findFirst({
      where: { status: 'AVAILABLE' },
    });

    if (!vehicle) {
      console.log(`[Dispatch] No available vehicle for shipment ${shipmentId}`);
      return null;
    }

    // Assign driver and vehicle
    const updated = await prisma.shipment.update({
      where: { id: shipmentId },
      data: {
        assignedDriverId: driver.id,
        assignedVehicleId: vehicle.id,
        dispatchType: 'AUTO',
        updatedAt: new Date(),
      },
    });

    // Create assignment record
    await prisma.vehicleAssignment.create({
      data: {
        vehicleId: vehicle.id,
        driverId: driver.id,
        shipmentId,
        assignmentStatus: 'ACTIVE',
      },
    });

    // Update statuses
    await Promise.all([
      prisma.driver.update({
        where: { id: driver.id },
        data: { status: 'ASSIGNED' },
      }),
      prisma.vehicle.update({
        where: { id: vehicle.id },
        data: { status: 'ASSIGNED' },
      }),
    ]);

    // Log event
    await ShipmentLifecycle.updateStatus(shipmentId, 'ASSIGNED', {
      driverId: driver.id,
      vehicleId: vehicle.id,
    });

    console.log(
      `[Dispatch] Assigned driver ${driver.id} to shipment ${shipmentId}`
    );
    return updated;
  }

  /**
   * Reassign driver if current driver unavailable
   */
  static async reassignDriver(shipmentId: string) {
    const shipment = await prisma.shipment.findUnique({
      where: { id: shipmentId },
      include: { originWarehouse: true, assignedDriver: true },
    });

    if (!shipment || !shipment.assignedDriver) {
      throw new Error('Shipment or assigned driver not found');
    }

    // Find alternative driver
    const alternativeDriver = await this.findNearestAvailableDriver(
      shipmentId,
      shipment.originWarehouse.latitude,
      shipment.originWarehouse.longitude
    );

    if (!alternativeDriver || alternativeDriver.id === shipment.assignedDriverId) {
      console.log(`[Dispatch] No alternative driver available for shipment ${shipmentId}`);
      return null;
    }

    // Unassign current driver
    await prisma.vehicleAssignment.updateMany({
      where: { shipmentId, assignmentStatus: 'ACTIVE' },
      data: { assignmentStatus: 'CANCELLED', unassignedAt: new Date() },
    });

    await prisma.driver.update({
      where: { id: shipment.assignedDriver.id },
      data: { status: 'AVAILABLE' },
    });

    // Reassign
    const updated = await prisma.shipment.update({
      where: { id: shipmentId },
      data: { assignedDriverId: alternativeDriver.id },
    });

    console.log(
      `[Dispatch] Reassigned shipment ${shipmentId} to driver ${alternativeDriver.id}`
    );
    return updated;
  }

  /**
   * Haversine distance formula (in km)
   */
  private static haversineDistance(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number
  ): number {
    const R = 6371; // Earth's radius in km
    const dLat = this.deg2rad(lat2 - lat1);
    const dLon = this.deg2rad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.deg2rad(lat1)) *
        Math.cos(this.deg2rad(lat2)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  private static deg2rad(deg: number): number {
    return deg * (Math.PI / 180);
  }
}
