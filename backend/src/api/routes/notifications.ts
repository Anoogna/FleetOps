import { Router } from 'express';
import { prisma } from '@/db/connection';

const router = Router();

// GET /api/v1/notifications
// Retrieves notifications for the logged in user
router.get('/', async (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const notifications = await prisma.notification.findMany({
      where: { recipientId: req.user.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    res.json(notifications);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

// PATCH /api/v1/notifications/:id/read
// Marks a specific notification as read
router.patch('/:id/read', async (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const updated = await prisma.notification.update({
      where: {
        id: req.params.id,
        recipientId: req.user.id,
      },
      data: {
        readAt: new Date(),
      },
    });

    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

export default router;
