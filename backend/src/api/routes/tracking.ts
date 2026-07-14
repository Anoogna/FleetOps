// src/api/routes/tracking.ts
import { Router } from 'express';
import { prisma } from '@/db/connection';

const router = Router();

/**
 * Publish location updates (from driver GPS or simulation)
 */
router.post('/location', async (req, res) => {
  try {
    const {
      driverId,
      shipmentId,
      latitude,
      longitude,
    } = req.body;

    if (!driverId || !shipmentId || latitude === undefined || longitude === undefined) {
      return res.status(400).json({ error: 'Missing required parameters: driverId, shipmentId, latitude, longitude' });
    }

    const location = await prisma.vehicleLocation.create({
      data: {
        driverId,
        shipmentId,
        latitude,
        longitude,
      },
    });

    // Update driver current coordinates
    await prisma.driver.update({
      where: { id: driverId },
      data: {
        currentLatitude: latitude,
        currentLongitude: longitude,
        lastSeenAt: new Date(),
      },
    });

    res.json(location);
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

/**
 * Get latest location for a shipment
 */
router.get('/shipments/:shipmentId/latest', async (req, res) => {
  try {
    const location = await prisma.vehicleLocation.findFirst({
      where: { shipmentId: req.params.shipmentId },
      orderBy: { recordedAt: 'desc' },
    });

    if (!location) return res.status(404).json({ error: 'No location tracking recorded' });
    res.json(location);
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

/**
 * Get location history for a shipment
 */
router.get('/shipments/:shipmentId/history', async (req, res) => {
  try {
    const { limit = 100 } = req.query;

    const locations = await prisma.vehicleLocation.findMany({
      where: {
        shipmentId: req.params.shipmentId,
      },
      orderBy: { recordedAt: 'asc' },
      take: parseInt(String(limit), 10),
    });

    res.json(locations);
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

export default router;
