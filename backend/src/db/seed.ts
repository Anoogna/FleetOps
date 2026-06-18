// backend/src/db/seed.ts
import { prisma } from '@/db/connection';

async function seed() {
  console.log('🌱 Seeding database...');

  try {
    // Clean existing data
    await prisma.shipment.deleteMany({});
    await prisma.driver.deleteMany({});
    await prisma.vehicle.deleteMany({});
    await prisma.warehouse.deleteMany({});
    await prisma.customer.deleteMany({});
    await prisma.manufacturer.deleteMany({});
    await prisma.organization.deleteMany({});
    await prisma.user.deleteMany({});

    // Create organization
    const org = await prisma.organization.create({
      data: {
        name: 'FleetOps Logistics',
        type: 'LOGISTICS',
        contactEmail: 'ops@fleetops.com',
        contactPhone: '+91-9999999999',
      },
    });

    // Create admin user
    const adminUser = await prisma.user.create({
      data: {
        email: 'admin@fleetops.com',
        phone: '+91-9000000001',
        passwordHash: 'hashed_password',
        fullName: 'Admin User',
        role: 'ADMIN',
      },
    });

    // Create warehouse
    const warehouse = await prisma.warehouse.create({
      data: {
        organizationId: org.id,
        name: 'Mumbai Warehouse',
        address: '123 Warehouse St',
        city: 'Mumbai',
        state: 'Maharashtra',
        country: 'India',
        latitude: 19.076,
        longitude: 72.8479,
        geofenceRadiusM: 500,
      },
    });

    // Create manufacturer
    const manufacturer = await prisma.manufacturer.create({
      data: {
        organizationId: org.id,
        code: 'MFG001',
        name: 'Sample Manufacturer',
      },
    });

    // Create inventory items
    const inventory1 = await prisma.inventoryItem.create({
      data: {
        manufacturerId: manufacturer.id,
        warehouseId: warehouse.id,
        sku: 'SKU001',
        name: 'Electronic Device',
        description: 'High-value electronic item',
        quantityAvailable: 100,
        unitOfMeasure: 'UNIT',
        latitude: 19.076,
        longitude: 72.8479,
        status: 'AVAILABLE',
      },
    });

    // Create customers
    const customer1 = await prisma.customer.create({
      data: {
        organizationId: org.id,
        name: 'John Doe',
        email: 'john@example.com',
        phone: '+91-9111111111',
        address: '456 Customer St',
        city: 'Bangalore',
        state: 'Karnataka',
        country: 'India',
        latitude: 12.9716,
        longitude: 77.5946,
      },
    });

    const customer2 = await prisma.customer.create({
      data: {
        organizationId: org.id,
        name: 'Jane Smith',
        email: 'jane@example.com',
        phone: '+91-9222222222',
        address: '789 Client Ave',
        city: 'Hyderabad',
        state: 'Telangana',
        country: 'India',
        latitude: 17.3850,
        longitude: 78.4867,
      },
    });

    // Create drivers
    const driverUser1 = await prisma.user.create({
      data: {
        email: 'driver1@fleetops.com',
        phone: '+91-8111111111',
        passwordHash: 'hashed_password',
        fullName: 'Driver One',
        role: 'DRIVER',
      },
    });

    const driver1 = await prisma.driver.create({
      data: {
        userId: driverUser1.id,
        licenseNumber: 'DL001',
        phone: '+91-8111111111',
        status: 'AVAILABLE',
        currentLatitude: 19.076,
        currentLongitude: 72.8479,
      },
    });

    const driverUser2 = await prisma.user.create({
      data: {
        email: 'driver2@fleetops.com',
        phone: '+91-8222222222',
        passwordHash: 'hashed_password',
        fullName: 'Driver Two',
        role: 'DRIVER',
      },
    });

    const driver2 = await prisma.driver.create({
      data: {
        userId: driverUser2.id,
        licenseNumber: 'DL002',
        phone: '+91-8222222222',
        status: 'AVAILABLE',
        currentLatitude: 19.076,
        currentLongitude: 72.8479,
      },
    });

    // Create vehicles
    const vehicle1 = await prisma.vehicle.create({
      data: {
        vehicleNumber: 'MH01AB1234',
        registrationNumber: 'MH01AB1234',
        type: 'TRUCK',
        capacityWeight: 5000,
        capacityVolume: 20,
        status: 'AVAILABLE',
        currentLatitude: 19.076,
        currentLongitude: 72.8479,
      },
    });

    const vehicle2 = await prisma.vehicle.create({
      data: {
        vehicleNumber: 'MH01CD5678',
        registrationNumber: 'MH01CD5678',
        type: 'VAN',
        capacityWeight: 2000,
        capacityVolume: 8,
        status: 'AVAILABLE',
        currentLatitude: 19.076,
        currentLongitude: 72.8479,
      },
    });

    // Create order and shipment
    const order = await prisma.order.create({
      data: {
        orderNumber: 'ORD001',
        manufacturerId: manufacturer.id,
        customerId: customer1.id,
        status: 'PENDING',
        priority: 'HIGH',
        requestedDeliveryDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
        createdBy: adminUser.id,
      },
    });

    await prisma.orderItem.create({
      data: {
        orderId: order.id,
        inventoryItemId: inventory1.id,
        quantity: 5,
        unitPrice: 1000,
      },
    });

    const shipment1 = await prisma.shipment.create({
      data: {
        shipmentNumber: 'SHP001',
        orderId: order.id,
        originWarehouseId: warehouse.id,
        destinationCustomerId: customer1.id,
        status: 'PENDING',
        dispatchType: 'AUTO',
        priority: 'HIGH',
        plannedDeliveryTime: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
        createdBy: adminUser.id,
      },
    });

    await prisma.shipmentItem.create({
      data: {
        shipmentId: shipment1.id,
        inventoryItemId: inventory1.id,
        quantity: 5,
      },
    });

    // Create route for shipment
    await prisma.shipmentRoute.create({
      data: {
        shipmentId: shipment1.id,
        routeProvider: 'OPENROUTESERVICE',
        routeGeometry: {
          type: 'LineString',
          coordinates: [
            [72.8479, 19.076],
            [77.5946, 12.9716],
          ],
        },
        distanceKm: 840,
        durationMinutes: 840,
      },
    });

    // Create geofence for warehouse
    const geofence = await prisma.geofence.create({
      data: {
        entityType: 'WAREHOUSE',
        entityId: warehouse.id,
        name: 'Mumbai Warehouse Gate',
        centerLatitude: 19.076,
        centerLongitude: 72.8479,
        radiusMeters: 500,
        geofenceType: 'ENTRY',
      },
    });

    console.log('✅ Database seeded successfully!');
    console.log(`
    Sample Data Created:
    - Organization: FleetOps Logistics
    - Warehouse: Mumbai (19.076, 72.8479)
    - Customers: John Doe (Bangalore), Jane Smith (Hyderabad)
    - Drivers: Driver One, Driver Two
    - Vehicles: 1 Truck, 1 Van
    - Shipment: SHP001 (PENDING - ready to dispatch)
    
    Try creating a shipment or dispatching SHP001!
    `);
  } catch (error) {
    console.error('❌ Seeding failed:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

seed();
