// src/types/index.ts
export interface Shipment {
  id: string;
  shipmentNumber: string;
  orderId?: string;
  originWarehouseId: string;
  destinationCustomerId: string;
  assignedDriverId?: string;
  assignedVehicleId?: string;
  status:
    | 'PENDING'
    | 'ASSIGNED'
    | 'AT_WAREHOUSE'
    | 'IN_TRANSIT'
    | 'ARRIVING'
    | 'DELIVERED'
    | 'CANCELLED'
    | 'DELAYED';
  dispatchType: 'AUTO' | 'MANUAL';
  plannedPickupTime?: string;
  plannedDeliveryTime?: string;
  actualPickupTime?: string;
  actualDeliveryTime?: string;
  eta?: string;
  priority: string;
  createdAt: string;
  updatedAt: string;
  destinationCustomer?: any;
  originWarehouse?: any;
  assignedDriver?: any;
  assignedVehicle?: any;
}

export interface VehicleLocation {
  id: string;
  vehicleId: string;
  driverId?: string;
  shipmentId?: string;
  latitude: number;
  longitude: number;
  speedKmph?: number;
  heading?: number;
  recordedAt: string;
}

export interface Driver {
  id: string;
  userId: string;
  licenseNumber: string;
  phone?: string;
  status: string;
  currentLatitude?: number;
  currentLongitude?: number;
  lastSeenAt?: string;
  user?: any;
}

export interface Vehicle {
  id: string;
  vehicleNumber: string;
  registrationNumber: string;
  type: string;
  capacityWeight?: number;
  capacityVolume?: number;
  status: string;
  currentLatitude?: number;
  currentLongitude?: number;
  lastSeenAt?: string;
}

export interface Notification {
  id: string;
  eventType: string;
  recipientType: string;
  recipientId: string;
  shipmentId?: string;
  channel: string;
  title: string;
  body: string;
  status: string;
  readAt?: string;
  createdAt: string;
}
