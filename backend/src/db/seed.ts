// backend/src/db/seed.ts
import { prisma } from '@/db/connection';
import bcrypt from 'bcryptjs';

async function seed() {
  console.log('🌱 Seeding database with simplified mock data...');

  try {
    // Clean existing data in order of dependency
    await prisma.notification.deleteMany({});
    await prisma.vehicleLocation.deleteMany({});
    await prisma.shipmentEvent.deleteMany({});
    await prisma.shipmentRoute.deleteMany({});
    await prisma.shipment.deleteMany({});
    await prisma.customer.deleteMany({});
    await prisma.driver.deleteMany({});
    await prisma.user.deleteMany({});
    await prisma.warehouse.deleteMany({});

    // Hash passwords
    const managerHash = await bcrypt.hash('warehousepassword', 10);
    const driverHash = await bcrypt.hash('driver1password', 10);
    const customerHash = await bcrypt.hash('customerpassword', 10);

    // 1. Create Warehouse
    const warehouse = await prisma.warehouse.create({
      data: {
        name: 'Mumbai Warehouse Hub',
        address: '123 Logiport Road, Bandra East',
        city: 'Mumbai',
        state: 'Maharashtra',
        country: 'India',
        latitude: 19.076,
        longitude: 72.8479,
      },
    });

    // 2. Create Warehouse Manager User
    const managerUser = await prisma.user.create({
      data: {
        email: 'warehouse@fleetops.com',
        phone: '+91-9000000002',
        passwordHash: managerHash,
        fullName: 'Mumbai Warehouse Manager',
        role: 'WAREHOUSE_MANAGER',
        warehouseId: warehouse.id,
      },
    });

    // 3. Create Driver User & Relation
    const driverUser = await prisma.user.create({
      data: {
        email: 'driver1@fleetops.com',
        phone: '+91-8111111111',
        passwordHash: driverHash,
        fullName: 'Rajesh Kumar (Driver 1)',
        role: 'DRIVER',
      },
    });

    const driver = await prisma.driver.create({
      data: {
        userId: driverUser.id,
        licenseNumber: 'DL-MH01-202300456',
        status: 'AVAILABLE',
        currentLatitude: 19.076,
        currentLongitude: 72.8479,
      },
    });

    // 4. Create Customer User & Relation
    const customerUser = await prisma.user.create({
      data: {
        email: 'customer1@fleetops.com',
        phone: '+91-9111111111',
        passwordHash: customerHash,
        fullName: 'John Doe (Customer)',
        role: 'CUSTOMER',
      },
    });

    const customer = await prisma.customer.create({
      data: {
        userId: customerUser.id,
        address: '456 Tech Park, MG Road',
        city: 'Bangalore',
        state: 'Karnataka',
        country: 'India',
        latitude: 12.9716,
        longitude: 77.5946,
      },
    });

    // 5. Create Initial Shipment (Pending)
    const shipment = await prisma.shipment.create({
      data: {
        shipmentNumber: 'SHP-SEEDED-01',
        originWarehouseId: warehouse.id,
        destinationCustomerId: customer.id,
        status: 'PENDING',
        priority: 'HIGH',
        createdBy: customerUser.id,
      },
    });

    // 6. Create Curved Highway Route Geometry between Mumbai & Bangalore
    const routeCoords: [number, number][] = [
      [72.8479, 19.076],     // Mumbai
      [73.8567, 18.5204],    // Pune
      [74.1240, 16.8302],    // Kolhapur
      [74.4977, 15.8497],    // Belagavi
      [75.0078, 15.3647],    // Hubballi
      [75.9218, 14.4644],    // Davanagere
      [76.3980, 13.3392],    // Tumakuru
      [77.5946, 12.9716]     // Bangalore
    ];

    await prisma.shipmentRoute.create({
      data: {
        shipmentId: shipment.id,
        routeProvider: 'MOCK',
        routeGeometry: {
          type: 'LineString',
          coordinates: routeCoords,
        },
        distanceKm: 980.5,
        durationMinutes: 980,
      },
    });

    // 7. Create Geofence event (first milestone log)
    await prisma.shipmentEvent.create({
      data: {
        shipmentId: shipment.id,
        eventType: 'PENDING',
        eventSource: 'SYSTEM',
        occurredAt: new Date(),
      },
    });

    console.log('✅ Database seeded successfully with simplified mock data!');
    console.log(`
    Credentials for login:
    - Warehouse Manager: warehouse@fleetops.com / warehousepassword
    - Driver 1: driver1@fleetops.com / driver1password
    - Customer 1: customer1@fleetops.com / customerpassword
    `);
  } catch (error) {
    console.error('❌ Seeding failed:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

seed();
