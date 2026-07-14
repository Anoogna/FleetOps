// src/services/authStore.ts
import { create } from 'zustand';
import { authAPI } from './api';

interface User {
  id: string;
  email: string;
  fullName: string;
  role: 'ADMIN' | 'WAREHOUSE_MANAGER' | 'DRIVER' | 'CUSTOMER';
  phone?: string;
  driver?: any;
  warehouseStaff?: any;
  customer?: any;
}

interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  loading: boolean;
  error: string | null;
  login: (credentials: any) => Promise<User>;
  register: (data: any) => Promise<User>;
  logout: () => void;
  checkAuth: () => Promise<void>;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  token: localStorage.getItem('token'),
  isAuthenticated: false,
  loading: true,
  error: null,

  login: async (credentials) => {
    set({ loading: true, error: null });
    try {
      const response = await authAPI.login(credentials);
      const { token } = response.data;
      localStorage.setItem('token', token);
      
      // Load full user details
      const meResponse = await authAPI.me();
      const fullUser = meResponse.data;

      set({ token, user: fullUser, isAuthenticated: true, loading: false });
      return fullUser;
    } catch (err: any) {
      const errMsg = err.response?.data?.error || 'Login failed';
      set({ error: errMsg, loading: false });
      throw new Error(errMsg);
    }
  },

  register: async (data) => {
    set({ loading: true, error: null });
    try {
      const response = await authAPI.register(data);
      const { token } = response.data;
      localStorage.setItem('token', token);

      // Load full user details
      const meResponse = await authAPI.me();
      const fullUser = meResponse.data;

      set({ token, user: fullUser, isAuthenticated: true, loading: false });
      return fullUser;
    } catch (err: any) {
      const errMsg = err.response?.data?.error || 'Registration failed';
      set({ error: errMsg, loading: false });
      throw new Error(errMsg);
    }
  },

  logout: () => {
    localStorage.removeItem('token');
    set({ token: null, user: null, isAuthenticated: false, error: null });
  },

  checkAuth: async () => {
    const token = localStorage.getItem('token');
    if (!token) {
      set({ user: null, isAuthenticated: false, loading: false });
      return;
    }
    try {
      const response = await authAPI.me();
      set({ user: response.data, isAuthenticated: true, loading: false });
    } catch (err) {
      console.error('[AuthStore] Session validation failed:', err);
      localStorage.removeItem('token');
      set({ token: null, user: null, isAuthenticated: false, loading: false });
    }
  },

  clearError: () => set({ error: null }),
}));
