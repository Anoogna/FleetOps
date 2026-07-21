// src/services/api.ts
import axios from 'axios';

const API_BASE = '/api/v1';

const apiClient = axios.create({
  baseURL: API_BASE,
});

// Request interceptor to attach JWT token
apiClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor to handle 401/Unauthorized redirects
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      console.warn('[API] Received 401 Unauthorized, clearing token');
      localStorage.removeItem('token');
      // Redirect if needed
    }
    return Promise.reject(error);
  }
);

export const authAPI = {
  login: (credentials: any) => apiClient.post('/auth/login', credentials),
  register: (data: any) => apiClient.post('/auth/register', data),
  me: () => apiClient.get('/auth/me'),
};

export const shipmentAPI = {
  create: (data: any) => apiClient.post('/shipments', data),
  update: (id: string, data: any) => apiClient.patch(`/shipments/${id}`, data),
  delete: (id: string) => apiClient.delete(`/shipments/${id}`),
  list: (filters?: any) => apiClient.get('/shipments', { params: filters }),
  getById: (id: string) => apiClient.get(`/shipments/${id}`),
  updateStatus: (id: string, status: string) =>
    apiClient.patch(`/shipments/${id}/status`, { status }),
  getNearbyDrivers: (id: string) => apiClient.get(`/shipments/${id}/nearby-drivers`),
  dispatch: (id: string) => apiClient.post(`/shipments/${id}/dispatch`),
  reassignDriver: (id: string) =>
    apiClient.post(`/shipments/${id}/reassign-driver`),
  getEvents: (id: string) => apiClient.get(`/shipments/${id}/events`),
  getWarehouses: () => apiClient.get('/shipments/meta/warehouses'),
  getCustomers: () => apiClient.get('/shipments/meta/customers'),
  getDrivers: () => apiClient.get('/shipments/meta/drivers'),
  assignDriver: (id: string, driverId: string) =>
    apiClient.post(`/shipments/${id}/assign-driver`, { driverId }),
  createDummyDrivers: () => apiClient.post('/shipments/meta/create-dummy-drivers'),
  accept: (id: string) => apiClient.post(`/shipments/${id}/accept`),
  reject: (id: string) => apiClient.post(`/shipments/${id}/reject`),
};

export const trackingAPI = {
  publishLocation: (data: any) => apiClient.post('/tracking/location', data),
  getLatestLocation: (vehicleId: string) =>
    apiClient.get(`/tracking/vehicles/${vehicleId}/latest`),
  getLocationHistory: (vehicleId: string, limit?: number) =>
    apiClient.get(`/tracking/vehicles/${vehicleId}/history`, {
      params: { limit },
    }),
  getGeofenceEvents: (vehicleId: string) =>
    apiClient.get(`/tracking/vehicles/${vehicleId}/geofence-events`),
};

export const simulationAPI = {
  getState: (id: string) => apiClient.get(`/simulation/${id}/state`),
  toggleAuto: (id: string, auto: boolean) =>
    apiClient.post(`/simulation/${id}/toggle`, { auto }),
  step: (id: string, step?: number) =>
    apiClient.post(`/simulation/${id}/step`, { step }),
  delay: (id: string, minutes?: number) =>
    apiClient.post(`/simulation/${id}/delay`, { minutes }),
  reset: (id: string) => apiClient.post(`/simulation/${id}/reset`),
};

export const notificationsAPI = {
  list: () => apiClient.get('/notifications'),
  markAsRead: (id: string) => apiClient.patch(`/notifications/${id}/read`),
};

export const driverAPI = {
  updateStatus: (status: string) => apiClient.patch('/drivers/status', { status }),
  getMe: () => apiClient.get('/drivers/me'),
};
