// src/api/routes/shipments.ts
import { Router } from 'express';
import { prisma } from '@/db/connection';
import { ShipmentLifecycle } from '@/core/shipment.model';
import { DispatchService } from '@/core/dispatch.service';
import { NotificationService } from '@/services/notification.service';

const router = Router();

/**
 * Create shipment
 */
router.post('/', async (req, res) => {
  try {
    const {
      orderId,
      originWarehouseId,
      destinationCustomerId,
      priority,
      plannedDeliveryTime,
    } = req.body;

    const shipment = await prisma.shipment.create({
      data: {
        shipmentNumber: `SHP-${Date.now()}`,
        orderId,
        originWarehouseId,
        destinationCustomerId,
        priority: priority || 'MEDIUM',
        plannedDeliveryTime: plannedDeliveryTime
          ? new Date(plannedDeliveryTime)
          : undefined,
        status: 'PENDING',
        createdBy: req.user?.id || 'system',
      },
      include: { destinationCustomer: true, originWarehouse: true },
    });

    // Emit notification
    await NotificationService.notify({
      eventType: 'ORDER_CREATED',
      recipientType: 'CUSTOMER',
      recipientId: shipment.destinationCustomerId,
      shipmentId: shipment.id,
      channel: 'IN_APP',
      title: 'Shipment Created',
      body: `Your shipment ${shipment.shipmentNumber} has been created.`,
    });

    res.status(201).json(shipment);
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

/**
 * Get all shipments
 */
router.get('/', async (req, res) => {
  try {
    const { status, driverId } = req.query;

    const shipments = await prisma.shipment.findMany({
      where: {
        status: status ? String(status) : undefined,
        assignedDriverId: driverId ? String(driverId) : undefined,
      },
      include: {
        destinationCustomer: true,
        originWarehouse: true,
        assignedDriver: true,
        assignedVehicle: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    res.json(shipments);
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

/**
 * Get shipment details with events
 */
router.get('/:id', async (req, res) => {
  try {
    const shipment = await prisma.shipment.findUnique({
      where: { id: req.params.id },
      include: {
        shipmentItems: { include: { inventoryItem: true } },
        shipmentEvents: { orderBy: { occurredAt: 'desc' } },
        shipmentRoutes: true,
        destinationCustomer: true,
        originWarehouse: true,
        assignedDriver: { include: { user: true } },
        assignedVehicle: true,
      },
    });

    if (!shipment) return res.status(404).json({ error: 'Not found' });
    res.json(shipment);
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

/**
 * Update shipment status
 */
router.patch('/:id/status', async (req, res) => {
  try {
    const { status } = req.body;
    const updated = await ShipmentLifecycle.updateStatus(
      req.params.id,
      status
    );
    res.json(updated);
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

/**
 * Auto-dispatch shipment
 */
router.post('/:id/dispatch', async (req, res) => {
  try {
    const dispatched = await DispatchService.autoDispatch(req.params.id);

    if (dispatched) {
      const driver = await prisma.driver.findUnique({
        where: { id: dispatched.assignedDriverId! },
        include: { user: true },
      });

      await NotificationService.notify({
        eventType: 'DRIVER_ASSIGNED',
        recipientType: 'DRIVER',
        recipientId: driver!.userId,
        shipmentId: dispatched.id,
        channel: 'IN_APP',
        title: 'New Shipment Assigned',
        body: `You have been assigned shipment ${dispatched.shipmentNumber}`,
      });
    }

    res.json(dispatched);
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

/**
 * Reassign driver
 */
router.post('/:id/reassign-driver', async (req, res) => {
  try {
    const reassigned = await DispatchService.reassignDriver(req.params.id);
    res.json(reassigned);
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

/**
 * Get shipment events
 */
router.get('/:id/events', async (req, res) => {
  try {
    const events = await prisma.shipmentEvent.findMany({
      where: { shipmentId: req.params.id },
      orderBy: { occurredAt: 'desc' },
    });
    res.json(events);
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

export default router;
