// backend/src/db/seed.ts
import { prisma } from '@/db/connection';
import bcrypt from 'bcryptjs';

async function seed() {
  console.log('🌱 Seeding database with hashed credentials...');

  try {
    // Clean existing data
    await prisma.shipmentItem.deleteMany({});
    await prisma.shipmentEvent.deleteMany({});
    await prisma.shipmentRoute.deleteMany({});
    await prisma.vehicleAssignment.deleteMany({});
    await prisma.vehicleLocation.deleteMany({});
    await prisma.geofenceEvent.deleteMany({});
    await prisma.notificationDelivery.deleteMany({});
    await prisma.notification.deleteMany({});
    await prisma.shipment.deleteMany({});
    await prisma.orderItem.deleteMany({});
    await prisma.order.deleteMany({});
    
    await prisma.driverShift.deleteMany({});
    await prisma.driver.deleteMany({});
    await prisma.vehicle.deleteMany({});
    await prisma.warehouseStaff.deleteMany({});
    await prisma.warehouse.deleteMany({});
    await prisma.inventoryItem.deleteMany({});
    await prisma.manufacturer.deleteMany({});
    await prisma.customer.deleteMany({});
    await prisma.organization.deleteMany({});
    await prisma.user.deleteMany({});
    await prisma.geofence.deleteMany({});

    // Create organization
    const org = await prisma.organization.create({
      data: {
        name: 'FleetOps Logistics',
        type: 'LOGISTICS',
        contactEmail: 'ops@fleetops.com',
        contactPhone: '+91-9999999999',
      },
    });

    // Hash passwords
    const adminHash = await bcrypt.hash('adminpassword', 10);
    const warehouseHash = await bcrypt.hash('warehousepassword', 10);
    const driver1Hash = await bcrypt.hash('driver1password', 10);
    const driver2Hash = await bcrypt.hash('driver2password', 10);
    const customer1Hash = await bcrypt.hash('customerpassword', 10);
    const customer2Hash = await bcrypt.hash('customerpassword', 10);

    // Create admin user
    const adminUser = await prisma.user.create({
      data: {
        email: 'admin@fleetops.com',
        phone: '+91-9000000001',
        passwordHash: adminHash,
        fullName: 'Admin User',
        role: 'ADMIN',
      },
    });

    // Create warehouse manager user
    const warehouseManagerUser = await prisma.user.create({
      data: {
        email: 'warehouse@fleetops.com',
        phone: '+91-9000000002',
        passwordHash: warehouseHash,
        fullName: 'Warehouse Manager',
        role: 'WAREHOUSE_MANAGER',
      },
    });

    // Create warehouse
    const warehouse = await prisma.warehouse.create({
      data: {
        organizationId: org.id,
        name: 'Mumbai Warehouse Hub',
        address: '123 Logiport Road, Bandra East',
        city: 'Mumbai',
        state: 'Maharashtra',
        country: 'India',
        latitude: 19.076,
        longitude: 72.8479,
        geofenceRadiusM: 500,
      },
    });

    // Link manager to warehouse
    await prisma.warehouseStaff.create({
      data: {
        userId: warehouseManagerUser.id,
        warehouseId: warehouse.id,
        staffRole: 'MANAGER',
      },
    });

    // Create manufacturer
    const manufacturer = await prisma.manufacturer.create({
      data: {
        organizationId: org.id,
        code: 'MFG001',
        name: 'Prime Electronics Corp',
      },
    });

    // Create inventory items
    const inventory1 = await prisma.inventoryItem.create({
      data: {
        manufacturerId: manufacturer.id,
        warehouseId: warehouse.id,
        sku: 'SKU001',
        name: 'SuperPhone 15 Pro',
        description: 'Flagship smart phone with AI chip',
        quantityAvailable: 250,
        unitOfMeasure: 'UNIT',
        latitude: 19.076,
        longitude: 72.8479,
        status: 'AVAILABLE',
      },
    });

    // Create customer users
    const customerUser1 = await prisma.user.create({
      data: {
        email: 'customer1@fleetops.com',
        phone: '+91-9111111111',
        passwordHash: customer1Hash,
        fullName: 'John Doe',
        role: 'CUSTOMER',
      },
    });

    const customer1 = await prisma.customer.create({
      data: {
        userId: customerUser1.id,
        organizationId: org.id,
        name: 'John Doe',
        email: 'customer1@fleetops.com',
        phone: '+91-9111111111',
        address: '456 Tech Park, MG Road',
        city: 'Bangalore',
        state: 'Karnataka',
        country: 'India',
        latitude: 12.9716,
        longitude: 77.5946,
      },
    });

    const customerUser2 = await prisma.user.create({
      data: {
        email: 'customer2@fleetops.com',
        phone: '+91-9222222222',
        passwordHash: customer2Hash,
        fullName: 'Jane Smith',
        role: 'CUSTOMER',
      },
    });

    const customer2 = await prisma.customer.create({
      data: {
        userId: customerUser2.id,
        organizationId: org.id,
        name: 'Jane Smith',
        email: 'customer2@fleetops.com',
        phone: '+91-9222222222',
        address: '789 Jubilee Hills Drive',
        city: 'Hyderabad',
        state: 'Telangana',
        country: 'India',
        latitude: 17.3850,
        longitude: 78.4867,
      },
    });

    // Create driver users and records
    const driverUser1 = await prisma.user.create({
      data: {
        email: 'driver1@fleetops.com',
        phone: '+91-8111111111',
        passwordHash: driver1Hash,
        fullName: 'Rajesh Kumar (Driver 1)',
        role: 'DRIVER',
      },
    });

    const driver1 = await prisma.driver.create({
      data: {
        userId: driverUser1.id,
        licenseNumber: 'DL-MH01-202300456',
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
        passwordHash: driver2Hash,
        fullName: 'Amit Patel (Driver 2)',
        role: 'DRIVER',
      },
    });

    const driver2 = await prisma.driver.create({
      data: {
        userId: driverUser2.id,
        licenseNumber: 'DL-MH12-202400987',
        phone: '+91-8222222222',
        status: 'AVAILABLE',
        currentLatitude: 19.076,
        currentLongitude: 72.8479,
      },
    });

    // Create vehicles
    const vehicle1 = await prisma.vehicle.create({
      data: {
        vehicleNumber: 'MH-01-AB-1234',
        registrationNumber: 'REG-MH01-1234',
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
        vehicleNumber: 'MH-12-CD-5678',
        registrationNumber: 'REG-MH12-5678',
        type: 'VAN',
        capacityWeight: 2000,
        capacityVolume: 8,
        status: 'AVAILABLE',
        currentLatitude: 19.076,
        currentLongitude: 72.8479,
      },
    });

    // Create an initial order & shipment
    const order = await prisma.order.create({
      data: {
        orderNumber: 'ORD001',
        manufacturerId: manufacturer.id,
        customerId: customer1.id,
        status: 'PENDING',
        priority: 'HIGH',
        requestedDeliveryDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
        createdBy: warehouseManagerUser.id,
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
        shipmentNumber: 'SHP-SEEDED-01',
        orderId: order.id,
        originWarehouseId: warehouse.id,
        destinationCustomerId: customer1.id,
        status: 'PENDING',
        dispatchType: 'MANUAL',
        priority: 'HIGH',
        plannedDeliveryTime: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
        createdBy: warehouseManagerUser.id,
      },
    });

    await prisma.shipmentItem.create({
      data: {
        shipmentId: shipment1.id,
        inventoryItemId: inventory1.id,
        quantity: 5,
      },
    });

    // Create a curved route geometry representing roads between Mumbai (19.076, 72.8479) and Bangalore (12.9716, 77.5946)
    // Generating 10 coordinates to simulate highway path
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
        shipmentId: shipment1.id,
        routeProvider: 'MOCK',
        routeGeometry: {
          type: 'LineString',
          coordinates: routeCoords,
        },
        distanceKm: 980,
        durationMinutes: 980,
      },
    });

    // Create geofence for warehouse
    await prisma.geofence.create({
      data: {
        entityType: 'WAREHOUSE',
        entityId: warehouse.id,
        name: 'Mumbai Warehouse Hub Main Gate',
        centerLatitude: 19.076,
        centerLongitude: 72.8479,
        radiusMeters: 500,
        geofenceType: 'ENTRY',
      },
    });

    console.log('✅ Database seeded successfully with hashed credentials!');
    console.log(`
    Credentials for login:
    - Warehouse Manager: warehouse@fleetops.com / warehousepassword
    - Driver 1: driver1@fleetops.com / driver1password
    - Driver 2: driver2@fleetops.com / driver2password
    - Customer 1: customer1@fleetops.com / customerpassword
    - Customer 2: customer2@fleetops.com / customerpassword
    `);
  } catch (error) {
    console.error('❌ Seeding failed:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

seed();
