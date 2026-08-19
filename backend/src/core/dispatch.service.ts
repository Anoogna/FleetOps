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
    radiusKm: number = 100
  ) {
    const shipment = await prisma.shipment.findUnique({
      where: { id: shipmentId },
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
      shipment.originWarehouse.longitude,
      100
    );

    if (!driver) {
      throw new Error('No available driver found within 100 km of the origin warehouse');
    }

    // Assign driver to shipment
    const updated = await prisma.shipment.update({
      where: { id: shipmentId },
      data: {
        assignedDriverId: driver.id,
        updatedAt: new Date(),
      },
    });

    // Update driver status and location to origin warehouse
    await prisma.driver.update({
      where: { id: driver.id },
      data: {
        status: 'ASSIGNED',
        currentLatitude: shipment.originWarehouse.latitude,
        currentLongitude: shipment.originWarehouse.longitude,
      },
    });

    // Log event
    await ShipmentLifecycle.updateStatus(shipmentId, 'ASSIGNED', {
      driverId: driver.id,
    });

    // Create initial vehicle location record at the origin warehouse
    await prisma.vehicleLocation.create({
      data: {
        driverId: driver.id,
        shipmentId: shipmentId,
        latitude: shipment.originWarehouse.latitude,
        longitude: shipment.originWarehouse.longitude,
      },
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

    // Make old driver AVAILABLE again
    await prisma.driver.update({
      where: { id: shipment.assignedDriver.id },
      data: { status: 'AVAILABLE' },
    });

    // Assign new driver and set their status to ASSIGNED
    const updated = await prisma.shipment.update({
      where: { id: shipmentId },
      data: { assignedDriverId: alternativeDriver.id },
    });

    await prisma.driver.update({
      where: { id: alternativeDriver.id },
      data: {
        status: 'ASSIGNED',
        currentLatitude: shipment.originWarehouse.latitude,
        currentLongitude: shipment.originWarehouse.longitude,
      },
    });

    // Create initial vehicle location record at the origin warehouse
    await prisma.vehicleLocation.create({
      data: {
        driverId: alternativeDriver.id,
        shipmentId: shipmentId,
        latitude: shipment.originWarehouse.latitude,
        longitude: shipment.originWarehouse.longitude,
      },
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
