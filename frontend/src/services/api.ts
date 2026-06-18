// src/services/api.ts
import axios from 'axios';
import type { Shipment, Driver, Vehicle, Notification } from '@/types';

const API_BASE = '/api/v1';

const apiClient = axios.create({
  baseURL: API_BASE,
});

export const shipmentAPI = {
  create: (data: any) => apiClient.post('/shipments', data),
  list: (filters?: any) =>
    apiClient.get('/shipments', { params: filters }),
  getById: (id: string) => apiClient.get(`/shipments/${id}`),
  updateStatus: (id: string, status: string) =>
    apiClient.patch(`/shipments/${id}/status`, { status }),
  dispatch: (id: string) => apiClient.post(`/shipments/${id}/dispatch`),
  reassignDriver: (id: string) =>
    apiClient.post(`/shipments/${id}/reassign-driver`),
  getEvents: (id: string) => apiClient.get(`/shipments/${id}/events`),
};

export const trackingAPI = {
  publishLocation: (data: any) =>
    apiClient.post('/tracking/location', data),
  getLatestLocation: (vehicleId: string) =>
    apiClient.get(`/tracking/vehicles/${vehicleId}/latest`),
  getLocationHistory: (vehicleId: string, limit?: number) =>
    apiClient.get(`/tracking/vehicles/${vehicleId}/history`, {
      params: { limit },
    }),
  getGeofenceEvents: (vehicleId: string) =>
    apiClient.get(`/tracking/vehicles/${vehicleId}/geofence-events`),
};
