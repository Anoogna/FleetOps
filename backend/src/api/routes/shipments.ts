import { Router } from 'express';
import { prisma } from '@/db/connection';
import { ShipmentStatus } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { RouteService } from '../../services/route.service';
import { ShipmentLifecycle } from '../../core/shipment.model';
import { DispatchService } from '../../core/dispatch.service';
import { NotificationService } from '../../services/notification.service';
import { broadcastETAUpdate, broadcastShipmentUpdate } from '../../socket/tracking.events';
import { SocketService } from '../../services/socket.service';

const router = Router();

/**
 * Create shipment
 */
router.post('/', async (req, res) => {
  try {
    const {
      originWarehouseId,
      destinationCustomerId,
      customerDetails,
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
    } else if (!destCustomerId && customerDetails) {
      // Dynamically create or resolve customer
      const existingUser = await prisma.user.findUnique({ where: { email: customerDetails.email } });
      if (existingUser) {
        let existingCustomer = await prisma.customer.findUnique({ where: { userId: existingUser.id } });
        if (!existingCustomer) {
          existingCustomer = await prisma.customer.create({
            data: {
              userId: existingUser.id,
              address: customerDetails.address,
              city: customerDetails.city,
              state: customerDetails.state || 'Unknown',
              country: customerDetails.country || 'Unknown',
              latitude: customerDetails.latitude,
              longitude: customerDetails.longitude,
            }
          });
        }
        destCustomerId = existingCustomer.id;
      } else {
        const passwordHash = await bcrypt.hash('customer123', 10);
        const newUser = await prisma.user.create({
           data: {
             email: customerDetails.email,
             fullName: customerDetails.name,
             passwordHash,
             role: 'CUSTOMER',
             phone: customerDetails.phone,
           }
        });
        const newCustomer = await prisma.customer.create({
           data: {
             userId: newUser.id,
             address: customerDetails.address,
             city: customerDetails.city,
             state: customerDetails.state || 'Unknown',
             country: customerDetails.country || 'Unknown',
             latitude: customerDetails.latitude,
             longitude: customerDetails.longitude,
           }
        });
        destCustomerId = newCustomer.id;
      }
    }

    if (!originWarehouseId) {
      return res.status(400).json({ error: 'Origin warehouse is required' });
    }

    if (!destCustomerId) {
      return res.status(400).json({ error: 'Destination customer is required. Provide either destinationCustomerId or customerDetails.' });
    }

    const shipment = await prisma.shipment.create({
      data: {
        shipmentNumber: `SHP-${Date.now()}`,
        originWarehouseId,
        destinationCustomerId: destCustomerId,
        priority: priority || 'MEDIUM',
        plannedDeliveryTime: plannedDeliveryTime
          ? new Date(plannedDeliveryTime)
          : undefined,
        status: 'PENDING',
        createdBy: req.user?.id || 'system',
      },
      include: { destinationCustomer: { include: { user: true } }, originWarehouse: true },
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
      recipientId: shipment.destinationCustomer.userId,
      shipmentId: shipment.id,
      channel: 'IN_APP',
      title: 'Shipment Created',
      body: `Your shipment ${shipment.shipmentNumber} has been created.`,
    });

    SocketService.broadcastShipmentListUpdate();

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
        destinationCustomer: { include: { user: true } },
        originWarehouse: true,
        assignedDriver: { include: { user: true } },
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
      include: { user: true },
    });
    
    const simplified = customers.map(c => ({
      id: c.id,
      name: c.user.fullName,
      city: c.city,
    }));
    
    res.json(simplified);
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
        shipmentEvents: { orderBy: { occurredAt: 'desc' } },
        shipmentRoute: true,
        destinationCustomer: { include: { user: true } },
        originWarehouse: true,
        assignedDriver: { include: { user: true } },
        vehicleLocations: { orderBy: { recordedAt: 'asc' } },
      },
    });

    if (!shipment) return res.status(404).json({ error: 'Not found' });
    res.json(shipment);
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

/**
 * Edit shipment details
 */
router.patch('/:id', async (req, res) => {
  try {
    const shipmentId = req.params.id;
    const { priority, customerDetails } = req.body;

    const shipment = await prisma.shipment.findUnique({
      where: { id: shipmentId },
      include: { destinationCustomer: { include: { user: true } }, originWarehouse: true }
    });

    if (!shipment) return res.status(404).json({ error: 'Shipment not found' });

    // Update customer details if provided
    let coordsChanged = false;
    if (customerDetails) {
      if (
        customerDetails.latitude !== shipment.destinationCustomer.latitude ||
        customerDetails.longitude !== shipment.destinationCustomer.longitude
      ) {
        coordsChanged = true;
      }

      await prisma.customer.update({
        where: { id: shipment.destinationCustomerId },
        data: {
          address: customerDetails.address,
          city: customerDetails.city,
          state: customerDetails.state || shipment.destinationCustomer.state,
          country: customerDetails.country || shipment.destinationCustomer.country,
          latitude: customerDetails.latitude,
          longitude: customerDetails.longitude,
        }
      });

      if (customerDetails.name) {
        await prisma.user.update({
          where: { id: shipment.destinationCustomer.userId },
          data: { fullName: customerDetails.name }
        });
      }
    }

    // Update shipment details
    const updatedShipment = await prisma.shipment.update({
      where: { id: shipmentId },
      data: {
        priority: priority || shipment.priority,
      },
      include: { destinationCustomer: { include: { user: true } }, originWarehouse: true, assignedDriver: { include: { user: true } } }
    });

    // Recompute route if coords changed
    if (coordsChanged) {
      try {
        const routeData = await RouteService.calculateRoute(
          updatedShipment.originWarehouse.latitude,
          updatedShipment.originWarehouse.longitude,
          updatedShipment.destinationCustomer.latitude,
          updatedShipment.destinationCustomer.longitude
        );

        // Delete old route and create new one
        await prisma.shipmentRoute.deleteMany({ where: { shipmentId } });
        await prisma.shipmentRoute.create({
          data: {
            shipmentId: shipmentId,
            routeProvider: process.env.OPENROUTESERVICE_API_KEY ? 'OPENROUTESERVICE' : 'MOCK',
            routeGeometry: routeData.geometry as any,
            distanceKm: routeData.distanceKm,
            durationMinutes: routeData.durationMinutes,
          },
        });

        // Update ETA
        const computedEta = new Date();
        computedEta.setMinutes(computedEta.getMinutes() + routeData.durationMinutes);
        await prisma.shipment.update({
          where: { id: shipmentId },
          data: { eta: computedEta },
        });
        updatedShipment.eta = computedEta;
      } catch (err) {
        console.error('[Shipment] Failed to recalculate route during edit:', err);
      }
    }

    const io = req.app.get('io');
    if (io) {
      broadcastShipmentUpdate(io, shipmentId, updatedShipment);
    }
    SocketService.broadcastShipmentListUpdate();

    res.json(updatedShipment);
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

/**
 * Haversine formula to calculate distance between two coordinates in km
 */
function getDistance(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371; // Radius of the earth in km
  const dLat = (lat2 - lat1) * (Math.PI / 180);  
  const dLon = (lon2 - lon1) * (Math.PI / 180); 
  const a = 
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) * 
    Math.sin(dLon / 2) * Math.sin(dLon / 2); 
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)); 
  return R * c;
}

/**
 * Get nearby drivers within 50km radius
 */
router.get('/:id/nearby-drivers', async (req, res) => {
  try {
    const shipment = await prisma.shipment.findUnique({
      where: { id: req.params.id },
      include: { originWarehouse: true }
    });
    if (!shipment) return res.status(404).json({ error: 'Shipment not found' });

    const originLat = shipment.originWarehouse.latitude;
    const originLon = shipment.originWarehouse.longitude;

    const drivers = await prisma.driver.findMany({
      where: { status: 'AVAILABLE' },
      include: { user: true }
    });

    const nearbyDrivers = drivers
      .filter(d => d.currentLatitude != null && d.currentLongitude != null)
      .map(d => {
        const distance = getDistance(originLat, originLon, d.currentLatitude!, d.currentLongitude!);
        return {
          id: d.id,
          name: d.user.fullName,
          email: d.user.email,
          status: d.status,
          latitude: d.currentLatitude,
          longitude: d.currentLongitude,
          distance
        };
      })
      .filter(d => d.distance <= 50)
      .sort((a, b) => a.distance - b.distance);

    res.json(nearbyDrivers);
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

/**
 * Get all available drivers list (metadata)
 */
router.get('/meta/drivers', async (req, res) => {
  try {
    const drivers = await prisma.driver.findMany({
      include: { user: true },
    });
    const simplified = drivers.map(d => ({
      id: d.id,
      name: d.user.fullName,
      email: d.user.email,
      status: d.status,
      latitude: d.currentLatitude,
      longitude: d.currentLongitude,
    }));
    res.json(simplified);
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

/**
 * Manually assign driver
 */
router.post('/:id/assign-driver', async (req, res) => {
  try {
    const { driverId } = req.body;
    if (!driverId) {
      return res.status(400).json({ error: 'driverId is required' });
    }

    const shipment = await prisma.shipment.findUnique({
      where: { id: req.params.id },
      include: { originWarehouse: true },
    });
    if (!shipment) {
      return res.status(404).json({ error: 'Shipment not found' });
    }

    const driver = await prisma.driver.findUnique({
      where: { id: driverId },
      include: { user: true },
    });
    if (!driver) {
      return res.status(404).json({ error: 'Driver not found' });
    }

    // Update driver status and location to origin warehouse
    await prisma.driver.update({
      where: { id: driver.id },
      data: {
        status: 'ASSIGNED',
        currentLatitude: shipment.originWarehouse.latitude,
        currentLongitude: shipment.originWarehouse.longitude,
      },
    });

    // Call updateStatus to transition shipment status and set assignedDriverId
    const updated = await ShipmentLifecycle.updateStatus(
      req.params.id,
      'ASSIGNED',
      { driverId: driver.id, eventSource: 'SYSTEM' },
      { assignedDriverId: driver.id }
    );

    // Create initial vehicle location record at the origin warehouse
    await prisma.vehicleLocation.create({
      data: {
        driverId: driver.id,
        shipmentId: shipment.id,
        latitude: shipment.originWarehouse.latitude,
        longitude: shipment.originWarehouse.longitude,
      },
    });

    console.log(`[Dispatch] Manually assigned driver ${driver.id} to shipment ${shipment.id}`);
    res.json(updated);
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

/**
 * Driver accepts shipment assignment
 */
router.post('/:id/accept', async (req, res) => {
  try {
    const shipmentId = req.params.id;
    const shipment = await prisma.shipment.findUnique({
      where: { id: shipmentId },
      include: { destinationCustomer: { include: { user: true } }, originWarehouse: true }
    });

    if (!shipment) return res.status(404).json({ error: 'Shipment not found' });
    
    // Ensure this driver is actually assigned to the shipment
    if (req.user?.role === 'DRIVER') {
      const driver = await prisma.driver.findUnique({
        where: { userId: req.user.id }
      });
      if (!driver || shipment.assignedDriverId !== driver.id) {
        return res.status(403).json({ error: 'You are not assigned to this shipment' });
      }
    }

    const updated = await ShipmentLifecycle.updateStatus(shipmentId, 'ACCEPTED', {
      eventSource: 'DRIVER'
    });

    res.json(updated);
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

/**
 * Driver rejects shipment assignment
 */
router.post('/:id/reject', async (req, res) => {
  try {
    const shipmentId = req.params.id;
    const shipment = await prisma.shipment.findUnique({
      where: { id: shipmentId },
      include: { destinationCustomer: { include: { user: true } }, originWarehouse: true }
    });

    if (!shipment) return res.status(404).json({ error: 'Shipment not found' });
    
    const driverId = shipment.assignedDriverId;
    if (!driverId) {
      return res.status(400).json({ error: 'No driver assigned to this shipment' });
    }

    // Ensure this driver is actually assigned to the shipment
    if (req.user?.role === 'DRIVER') {
      const driver = await prisma.driver.findUnique({
        where: { userId: req.user.id }
      });
      if (!driver || shipment.assignedDriverId !== driver.id) {
        return res.status(403).json({ error: 'You are not assigned to this shipment' });
      }
    }

    // 1. Revert shipment status to PENDING and unassign driver
    const updated = await prisma.shipment.update({
      where: { id: shipmentId },
      data: {
        status: 'PENDING',
        assignedDriverId: null,
        updatedAt: new Date()
      }
    });

    // 2. Make driver status AVAILABLE again
    const driver = await prisma.driver.update({
      where: { id: driverId },
      data: {
        status: 'AVAILABLE'
      },
      include: { user: true }
    });

    // 3. Log event
    await prisma.shipmentEvent.create({
      data: {
        shipmentId,
        eventType: 'PENDING', // Reset back to pending
        eventSource: 'DRIVER',
        eventPayload: { rejectedByDriverId: driverId },
        occurredAt: new Date()
      }
    });

    // 4. Notify warehouse manager that assignment was declined
    const warehouseStaffUser = await prisma.user.findFirst({
      where: { role: 'WAREHOUSE_MANAGER' }
    });
    if (warehouseStaffUser) {
      await NotificationService.notify({
        eventType: 'DRIVER_REJECTED',
        recipientType: 'WAREHOUSE',
        recipientId: warehouseStaffUser.id,
        shipmentId: shipment.id,
        channel: 'IN_APP',
        title: 'Assignment Declined',
        body: `Driver ${driver.user.fullName} declined shipment ${shipment.shipmentNumber}.`,
      });
    }

    // 5. Broadcast updates
    const io = req.app.get('io');
    if (io) {
      broadcastShipmentUpdate(io, shipment.id, updated);
    }
    SocketService.broadcastShipmentListUpdate();

    res.json(updated);
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

/**
 * Generate dummy drivers near existing warehouses
 */
router.post('/meta/create-dummy-drivers', async (req, res) => {
  try {
    const warehouses = await prisma.warehouse.findMany();
    if (warehouses.length === 0) {
      return res.status(400).json({ error: 'No warehouses found to place dummy drivers near' });
    }

    const createdDrivers = [];
    const passwordHash = await bcrypt.hash('driverpassword', 10);

    for (let i = 0; i < warehouses.length; i++) {
      const wh = warehouses[i];
      // Create 2 dummy drivers near this warehouse
      for (let j = 1; j <= 2; j++) {
        const email = `dummy.driver.${wh.id.slice(0, 5)}.${j}@fleetops.com`;
        
        const existing = await prisma.user.findUnique({
          where: { email },
        });

        if (!existing) {
          const fullName = `Dummy Driver ${j} (${wh.city})`;
          const license = `DL-DUMMY-${wh.id.slice(0, 4)}-${j}-${Date.now().toString().slice(-4)}`;

          // Offset location slightly (within 2-5km)
          const offsetLat = wh.latitude + (Math.random() - 0.5) * 0.04;
          const offsetLon = wh.longitude + (Math.random() - 0.5) * 0.04;

          const result = await prisma.$transaction(async (tx) => {
            const user = await tx.user.create({
              data: {
                email,
                fullName,
                passwordHash,
                role: 'DRIVER',
                phone: `+91-9999900${j}${i}`,
              },
            });

            const driver = await tx.driver.create({
              data: {
                userId: user.id,
                licenseNumber: license,
                status: 'AVAILABLE',
                currentLatitude: offsetLat,
                currentLongitude: offsetLon,
              },
              include: { user: true },
            });

            return driver;
          });
          createdDrivers.push(result);
        }
      }
    }

    res.json({ message: `Dummy drivers verified/created`, count: createdDrivers.length, drivers: createdDrivers });
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

/**
 * DELETE /api/v1/shipments/:id
 * Delete shipment (Warehouse Manager permission required)
 */
router.delete('/:id', async (req, res) => {
  try {
    if (req.user?.role !== 'WAREHOUSE_MANAGER') {
      return res.status(403).json({ error: 'Permission denied: Only Warehouse Managers can delete shipments' });
    }

    const { id } = req.params;

    const existing = await prisma.shipment.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: 'Shipment not found' });
    }

    await prisma.shipment.delete({ where: { id } });

    SocketService.broadcastShipmentListUpdate();

    res.json({ message: `Shipment ${existing.shipmentNumber} deleted successfully`, id });
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

export default router;
