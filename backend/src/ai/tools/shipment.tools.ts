import { prisma } from '../../db/connection.js';
import { ShipmentStatus } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { DispatchService } from '../../core/dispatch.service.js';
import { SocketService } from '../../services/socket.service.js';

export interface GetShipmentStatusArgs {
  shipmentIdentifier?: string;
}

export interface CreateShipmentArgs {
  originWarehouseIdentifier?: string;
  destinationCustomerIdentifier?: string;
  customerName?: string;
  customerEmail?: string;
  customerAddress?: string;
  customerCity?: string;
  latitude?: number;
  longitude?: number;
  priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
}

export class ShipmentAITools {
  /**
   * Fetch detailed shipment status, current driver/vehicle location, and ETA.
   */
  static async getShipmentStatus(identifier?: string, userId?: string, userRole?: string) {
    let whereClause: any = {};

    if (identifier) {
      const cleanId = identifier.trim();
      whereClause = {
        OR: [
          { id: cleanId },
          { shipmentNumber: { equals: cleanId, mode: 'insensitive' } },
          { shipmentNumber: { contains: cleanId, mode: 'insensitive' } },
        ],
      };
    } else if (userId && userRole === 'CUSTOMER') {
      const customer = await prisma.customer.findUnique({ where: { userId } });
      if (customer) {
        whereClause = { destinationCustomerId: customer.id };
      }
    } else if (userId && userRole === 'DRIVER') {
      const driver = await prisma.driver.findUnique({ where: { userId } });
      if (driver) {
        whereClause = { assignedDriverId: driver.id };
      }
    }

    const shipments = await prisma.shipment.findMany({
      where: whereClause,
      take: 5,
      orderBy: { updatedAt: 'desc' },
      include: {
        originWarehouse: true,
        destinationCustomer: {
          include: {
            user: {
              select: { fullName: true, email: true, phone: true },
            },
          },
        },
        assignedDriver: {
          include: {
            user: {
              select: { fullName: true, phone: true },
            },
          },
        },
        shipmentRoute: true,
        vehicleLocations: {
          orderBy: { recordedAt: 'desc' },
          take: 1,
        },
      },
    });

    if (!shipments || shipments.length === 0) {
      return {
        success: false,
        message: identifier
          ? `No shipment found matching "${identifier}". Please check the shipment number.`
          : `No active shipments found.`,
      };
    }

    const results = shipments.map((s) => {
      let currentLat = s.originWarehouse.latitude;
      let currentLon = s.originWarehouse.longitude;
      let locationDescription = `Origin: ${s.originWarehouse.name}, ${s.originWarehouse.city}`;

      if (s.vehicleLocations && s.vehicleLocations.length > 0) {
        currentLat = s.vehicleLocations[0].latitude;
        currentLon = s.vehicleLocations[0].longitude;
        locationDescription = `Live Coordinates (${currentLat.toFixed(4)}, ${currentLon.toFixed(4)})`;
      } else if (s.assignedDriver?.currentLatitude && s.assignedDriver?.currentLongitude) {
        currentLat = s.assignedDriver.currentLatitude;
        currentLon = s.assignedDriver.currentLongitude;
        locationDescription = `Driver Location (${currentLat.toFixed(4)}, ${currentLon.toFixed(4)})`;
      } else if (s.status === ShipmentStatus.DELIVERED) {
        currentLat = s.destinationCustomer.latitude;
        currentLon = s.destinationCustomer.longitude;
        locationDescription = `Delivered at ${s.destinationCustomer.city}`;
      }

      let etaText = 'Not estimated yet';
      if (s.eta) {
        const diffMs = new Date(s.eta).getTime() - Date.now();
        const diffMins = Math.round(diffMs / (1000 * 60));
        if (s.status === ShipmentStatus.DELIVERED) {
          etaText = 'Delivered';
        } else if (diffMins > 0) {
          if (diffMins < 60) {
            etaText = `Approx ${diffMins} minutes (${new Date(s.eta).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`;
          } else {
            const hours = (diffMins / 60).toFixed(1);
            etaText = `Approx ${hours} hours (${new Date(s.eta).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`;
          }
        } else {
          etaText = `Arriving imminently (${new Date(s.eta).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`;
        }
      } else if (s.shipmentRoute?.durationMinutes) {
        etaText = `Est. duration: ${s.shipmentRoute.durationMinutes} mins`;
      }

      return {
        id: s.id,
        shipmentNumber: s.shipmentNumber,
        status: s.status,
        priority: s.priority,
        origin: `${s.originWarehouse.name} (${s.originWarehouse.city})`,
        destination: `${s.destinationCustomer.user.fullName} (${s.destinationCustomer.city})`,
        destinationAddress: `${s.destinationCustomer.address}, ${s.destinationCustomer.city}`,
        driverName: s.assignedDriver?.user?.fullName || 'Unassigned',
        driverPhone: s.assignedDriver?.user?.phone || null,
        currentLocation: {
          latitude: currentLat,
          longitude: currentLon,
          description: locationDescription,
        },
        eta: etaText,
        etaDate: s.eta,
        createdAt: s.createdAt,
      };
    });

    return {
      success: true,
      count: results.length,
      shipments: results,
    };
  }

  /**
   * Helper tool to retrieve warehouses & customers for entity resolution.
   */
  static async getWarehousesAndCustomers() {
    const warehouses = await prisma.warehouse.findMany({
      select: { id: true, name: true, city: true, address: true, latitude: true, longitude: true },
    });
    const customers = await prisma.customer.findMany({
      select: {
        id: true,
        address: true,
        city: true,
        user: { select: { fullName: true, email: true } },
      },
    });
    return { warehouses, customers };
  }

  /**
   * Create a new shipment (Warehouse Manager role required).
   */
  static async createShipment(args: CreateShipmentArgs, creatorUserId: string, creatorRole: string) {
    if (creatorRole !== 'WAREHOUSE_MANAGER') {
      return {
        success: false,
        message: 'Permission denied: Only Warehouse Managers can create shipments using AI.',
      };
    }

    const warehouses = await prisma.warehouse.findMany();
    if (!warehouses || warehouses.length === 0) {
      return {
        success: false,
        message: 'No warehouses available in system to create shipment from.',
      };
    }

    // Resolve Origin Warehouse
    let originWarehouse = warehouses.find(
      (w) =>
        (args.originWarehouseIdentifier && w.id === args.originWarehouseIdentifier) ||
        (args.originWarehouseIdentifier && w.name.toLowerCase().includes(args.originWarehouseIdentifier.toLowerCase())) ||
        (args.originWarehouseIdentifier && w.city.toLowerCase().includes(args.originWarehouseIdentifier.toLowerCase()))
    );

    if (!originWarehouse) {
      originWarehouse = warehouses[0];
    }

    // Resolve Destination Customer
    let destCustomerId: string | null = null;
    let destCustomerName: string = args.customerName || 'Customer';

    if (args.destinationCustomerIdentifier) {
      const customer = await prisma.customer.findFirst({
        where: {
          OR: [
            { id: args.destinationCustomerIdentifier },
            { user: { fullName: { contains: args.destinationCustomerIdentifier, mode: 'insensitive' } } },
            { user: { email: { contains: args.destinationCustomerIdentifier, mode: 'insensitive' } } },
          ],
        },
        include: { user: true },
      });
      if (customer) {
        destCustomerId = customer.id;
        destCustomerName = customer.user.fullName;
      }
    }

    if (!destCustomerId) {
      const email = args.customerEmail || `customer_${Date.now()}@fleetops.com`;
      const name = args.customerName || 'New Customer';
      const city = args.customerCity || originWarehouse.city;
      const address = args.customerAddress || `100 Main St, ${city}`;

      const targetLat = args.latitude ?? (originWarehouse.latitude + (Math.random() * 0.08 + 0.02));
      const targetLon = args.longitude ?? (originWarehouse.longitude + (Math.random() * 0.08 + 0.02));

      const existingUser = await prisma.user.findUnique({ where: { email } });
      if (existingUser) {
        let customer = await prisma.customer.findUnique({ where: { userId: existingUser.id } });
        if (!customer) {
          customer = await prisma.customer.create({
            data: {
              userId: existingUser.id,
              address,
              city,
              state: originWarehouse.state,
              country: originWarehouse.country,
              latitude: targetLat,
              longitude: targetLon,
            },
          });
        }
        destCustomerId = customer.id;
        destCustomerName = existingUser.fullName;
      } else {
        const passwordHash = await bcrypt.hash('customer123', 10);
        const newUser = await prisma.user.create({
          data: {
            email,
            fullName: name,
            passwordHash,
            role: 'CUSTOMER',
            phone: '+1-555-0199',
          },
        });
        const newCustomer = await prisma.customer.create({
          data: {
            userId: newUser.id,
            address,
            city,
            state: originWarehouse.state,
            country: originWarehouse.country,
            latitude: targetLat,
            longitude: targetLon,
          },
        });
        destCustomerId = newCustomer.id;
        destCustomerName = name;
      }
    }

    const shipmentNumber = `SHP-${Date.now()}`;
    const priority = args.priority || 'MEDIUM';

    const newShipment = await prisma.shipment.create({
      data: {
        shipmentNumber,
        originWarehouseId: originWarehouse.id,
        destinationCustomerId: destCustomerId,
        priority,
        status: 'PENDING',
        createdBy: creatorUserId,
      },
      include: {
        originWarehouse: true,
        destinationCustomer: { include: { user: true } },
      },
    });

    let driverAssigned = false;
    try {
      const assigned = await DispatchService.autoDispatch(newShipment.id);
      if (assigned) {
        driverAssigned = true;
      }
    } catch (dispatchErr) {
      console.warn('[AI Tools] Auto-dispatch check:', dispatchErr);
    }

    const updated = await prisma.shipment.findUnique({
      where: { id: newShipment.id },
      include: {
        originWarehouse: true,
        destinationCustomer: { include: { user: true } },
        assignedDriver: { include: { user: true } },
        shipmentRoute: true,
      },
    });

    try {
      SocketService.broadcastShipmentListUpdate();
    } catch (sockErr) {
      console.warn('[AI Tools] Failed to broadcast socket list update:', sockErr);
    }

    return {
      success: true,
      message: `Shipment ${shipmentNumber} created successfully from ${originWarehouse.name} to ${destCustomerName}.`,
      shipment: {
        id: updated?.id || newShipment.id,
        shipmentNumber,
        status: updated?.status || 'PENDING',
        priority,
        origin: originWarehouse.name,
        destination: destCustomerName,
        driverAssigned: driverAssigned ? updated?.assignedDriver?.user.fullName : 'Pending driver assignment',
        eta: updated?.eta ? new Date(updated.eta).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Calculating route...',
      },
    };
  }

  /**
   * Delete a shipment (Warehouse Manager role required).
   */
  static async deleteShipment(identifier: string, userId: string, userRole: string) {
    if (userRole !== 'WAREHOUSE_MANAGER') {
      return {
        success: false,
        message: 'Permission denied: Only Warehouse Managers can delete shipments.',
      };
    }

    if (!identifier) {
      return {
        success: false,
        message: 'Please specify the shipment ID or number to delete (e.g. "Delete shipment SHP-101").',
      };
    }

    const cleanId = identifier.trim();
    const shipment = await prisma.shipment.findFirst({
      where: {
        OR: [
          { id: cleanId },
          { shipmentNumber: { equals: cleanId, mode: 'insensitive' } },
          { shipmentNumber: { contains: cleanId, mode: 'insensitive' } },
        ],
      },
    });

    if (!shipment) {
      return {
        success: false,
        message: `No shipment found matching "${identifier}".`,
      };
    }

    await prisma.shipment.delete({ where: { id: shipment.id } });

    try {
      SocketService.broadcastShipmentListUpdate();
    } catch (sockErr) {
      console.warn('[AI Tools] Failed to broadcast socket list update on delete:', sockErr);
    }

    return {
      success: true,
      message: `Shipment ${shipment.shipmentNumber} was successfully deleted.`,
      shipment: { id: shipment.id, shipmentNumber: shipment.shipmentNumber },
    };
  }
}
