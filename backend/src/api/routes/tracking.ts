// src/api/routes/tracking.ts
import { Router } from 'express';
import { prisma } from '@/db/connection';

const router = Router();

/**
 * Publish vehicle location (from driver GPS or simulation)
 */
router.post('/location', async (req, res) => {
  try {
    const {
      vehicleId,
      driverId,
      shipmentId,
      latitude,
      longitude,
      speed,
      heading,
      accuracy,
    } = req.body;

    const location = await prisma.vehicleLocation.create({
      data: {
        vehicleId,
        driverId,
        shipmentId,
        latitude,
        longitude,
        speedKmph: speed,
        heading,
        accuracyMeters: accuracy,
      },
    });

    // Update vehicle current position
    await prisma.vehicle.update({
      where: { id: vehicleId },
      data: {
        currentLatitude: latitude,
        currentLongitude: longitude,
        lastSeenAt: new Date(),
      },
    });

    // Update driver current position
    if (driverId) {
      await prisma.driver.update({
        where: { id: driverId },
        data: {
          currentLatitude: latitude,
          currentLongitude: longitude,
          lastSeenAt: new Date(),
        },
      });
    }

    res.json(location);
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

/**
 * Get latest vehicle location
 */
router.get('/vehicles/:vehicleId/latest', async (req, res) => {
  try {
    const location = await prisma.vehicleLocation.findFirst({
      where: { vehicleId: req.params.vehicleId },
      orderBy: { recordedAt: 'desc' },
    });

    if (!location) return res.status(404).json({ error: 'Not found' });
    res.json(location);
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

/**
 * Get vehicle location history
 */
router.get('/vehicles/:vehicleId/history', async (req, res) => {
  try {
    const { limit = 100, shipmentId } = req.query;

    const locations = await prisma.vehicleLocation.findMany({
      where: {
        vehicleId: req.params.vehicleId,
        shipmentId: shipmentId ? String(shipmentId) : undefined,
      },
      orderBy: { recordedAt: 'asc' },
      take: parseInt(String(limit), 10),
    });

    res.json(locations);
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

/**
 * Get geofence events for vehicle
 */
router.get('/vehicles/:vehicleId/geofence-events', async (req, res) => {
  try {
    const events = await prisma.geofenceEvent.findMany({
      where: { vehicleId: req.params.vehicleId },
      include: { geofence: true },
      orderBy: { enteredAt: 'desc' },
      take: 50,
    });

    res.json(events);
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

export default router;
