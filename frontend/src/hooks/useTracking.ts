// src/hooks/useTracking.ts
import { useState, useEffect } from 'react';
import { TrackingSocket } from '@/services/socket';
import type { VehicleLocation } from '@/types';

export function useVehicleTracking(vehicleId: string) {
  const [location, setLocation] = useState<VehicleLocation | null>(null);
  const [locations, setLocations] = useState<VehicleLocation[]>([]);

  useEffect(() => {
    const socket = TrackingSocket.connect();
    TrackingSocket.subscribeVehicle(vehicleId);

    socket.on('vehicle:location', (data: VehicleLocation) => {
      setLocation(data);
      setLocations((prev) => [...prev.slice(-99), data]); // Keep last 100
    });

    return () => {
      // Cleanup
    };
  }, [vehicleId]);

  return { location, locations };
}

export function useShipmentTracking(shipmentId: string) {
  const [shipmentState, setShipmentState] = useState<any>(null);
  const [eta, setEta] = useState<Date | null>(null);

  useEffect(() => {
    const socket = TrackingSocket.connect();
    TrackingSocket.subscribeShipment(shipmentId);

    socket.on('shipment:state', (data: any) => {
      setShipmentState(data);
    });

    socket.on('shipment:updated', (data: any) => {
      setShipmentState((prev: any) =>
        prev ? { ...prev, ...data } : data
      );
    });

    socket.on('eta:updated', (data: any) => {
      setEta(new Date(data.eta));
    });

    return () => {
      // Cleanup
    };
  }, [shipmentId]);

  return { shipmentState, eta };
}
