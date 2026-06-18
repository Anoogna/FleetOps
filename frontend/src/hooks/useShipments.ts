// src/hooks/useShipments.ts
import { useState, useEffect } from 'react';
import { shipmentAPI } from '@/services/api';
import type { Shipment } from '@/types';

export function useShipments() {
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetch = async () => {
      try {
        setLoading(true);
        const response = await shipmentAPI.list();
        setShipments(response.data);
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setLoading(false);
      }
    };

    fetch();
    const interval = setInterval(fetch, 10000); // Refresh every 10s
    return () => clearInterval(interval);
  }, []);

  const dispatch = async (shipmentId: string) => {
    try {
      const response = await shipmentAPI.dispatch(shipmentId);
      setShipments((prev) =>
        prev.map((s) => (s.id === shipmentId ? response.data : s))
      );
      return response.data;
    } catch (err) {
      setError((err as Error).message);
      throw err;
    }
  };

  return { shipments, loading, error, dispatch };
}

export function useShipmentDetail(shipmentId: string) {
  const [shipment, setShipment] = useState<Shipment | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetch = async () => {
      try {
        setLoading(true);
        const response = await shipmentAPI.getById(shipmentId);
        setShipment(response.data);
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setLoading(false);
      }
    };

    fetch();
  }, [shipmentId]);

  return { shipment, loading, error };
}
