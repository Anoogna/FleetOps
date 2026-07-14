import { Router } from 'express';
import { prisma } from '@/db/connection';
import { DriverStatus } from '@prisma/client';
import { SocketService } from '@/services/socket.service';

const router = Router();

/**
 * Update driver status (AVAILABLE, ASSIGNED)
 */
router.patch('/status', async (req, res) => {
  try {
    const { status } = req.body;
    
    if (!req.user || req.user.role !== 'DRIVER') {
      return res.status(403).json({ error: 'Only drivers can update their status here' });
    }

    if (status !== 'AVAILABLE' && status !== 'ASSIGNED') {
      return res.status(400).json({ error: 'Invalid status' });
    }

    // Find the driver profile for this user
    const driver = await prisma.driver.findUnique({
      where: { userId: req.user.id },
    });

    if (!driver) {
      return res.status(404).json({ error: 'Driver profile not found' });
    }

    const updatedDriver = await prisma.driver.update({
      where: { id: driver.id },
      data: { status: status as DriverStatus },
      include: { user: true }
    });

    res.json(updatedDriver);
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

/**
 * Get current driver profile
 */
router.get('/me', async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'DRIVER') {
      return res.status(403).json({ error: 'Unauthorized' });
    }
    const driver = await prisma.driver.findUnique({
      where: { userId: req.user.id },
      include: { user: true }
    });
    if (!driver) return res.status(404).json({ error: 'Driver profile not found' });
    res.json(driver);
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

export default router;
