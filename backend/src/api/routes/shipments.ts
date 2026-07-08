import { Router } from 'express';
import { prisma } from '@/db/connection';
import { ShipmentLifecycle } from '@/core/shipment.model';
import { DispatchService } from '@/core/dispatch.service';
import { NotificationService } from '@/services/notification.service';
import { RouteService } from '@/services/route.service';
import { ShipmentStatus } from '@prisma/client';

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

    let destCustomerId = destinationCustomerId;
    
    if (req.user?.role === 'CUSTOMER') {
      const customer = await prisma.customer.findUnique({
        where: { userId: req.user.id },
      });
      if (!customer) {
        return res.status(400).json({ error: 'Customer profile not found for this user account' });
      }
      destCustomerId = customer.id;
    }

    if (!originWarehouseId) {
      return res.status(400).json({ error: 'Origin warehouse is required' });
    }

    if (!destCustomerId) {
      return res.status(400).json({ error: 'Destination customer is required' });
    }

    const shipment = await prisma.shipment.create({
      data: {
        shipmentNumber: `SHP-${Date.now()}`,
        orderId,
        originWarehouseId,
        destinationCustomerId: destCustomerId,
        priority: priority || 'MEDIUM',
        plannedDeliveryTime: plannedDeliveryTime
          ? new Date(plannedDeliveryTime)
          : undefined,
        status: 'PENDING',
        dispatchType: 'MANUAL',
        createdBy: req.user?.id || 'system',
      },
      include: { destinationCustomer: true, originWarehouse: true },
    });

    // Calculate and save route geometry
    let computedEta = undefined;
    try {
      const routeData = await RouteService.calculateRoute(
        shipment.originWarehouse.latitude,
        shipment.originWarehouse.longitude,
        shipment.destinationCustomer.latitude,
        shipment.destinationCustomer.longitude
      );

      await prisma.shipmentRoute.create({
        data: {
          shipmentId: shipment.id,
          routeProvider: process.env.OPENROUTESERVICE_API_KEY ? 'OPENROUTESERVICE' : 'MOCK',
          routeGeometry: routeData.geometry as any,
          distanceKm: routeData.distanceKm,
          durationMinutes: routeData.durationMinutes,
        },
      });

      // Update ETA based on route duration
      computedEta = new Date();
      computedEta.setMinutes(computedEta.getMinutes() + routeData.durationMinutes);
      await prisma.shipment.update({
        where: { id: shipment.id },
        data: { eta: computedEta },
      });
    } catch (routeErr) {
      console.error('[Shipment] Failed to create route details:', routeErr);
    }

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

    res.status(201).json({
      ...shipment,
      eta: computedEta || shipment.eta,
    });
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
        status: status ? (String(status) as ShipmentStatus) : undefined,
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
 * Get warehouses list (metadata)
 */
router.get('/meta/warehouses', async (req, res) => {
  try {
    const warehouses = await prisma.warehouse.findMany({
      orderBy: { name: 'asc' },
    });
    res.json(warehouses);
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

/**
 * Get customers list (metadata)
 */
router.get('/meta/customers', async (req, res) => {
  try {
    const customers = await prisma.customer.findMany({
      orderBy: { name: 'asc' },
    });
    res.json(customers);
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
