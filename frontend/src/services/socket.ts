// src/services/socket.ts
import { io, Socket } from 'socket.io-client';

export class TrackingSocket {
  private static instance: Socket | null = null;

  static connect(): Socket {
    if (!this.instance) {
      this.instance = io('/tracking', {
        reconnection: true,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 5000,
        reconnectionAttempts: 5,
      });

      this.instance.on('connect', () => {
        console.log('[Socket] Connected');
      });

      this.instance.on('disconnect', () => {
        console.log('[Socket] Disconnected');
      });

      this.instance.on('error', (error) => {
        console.error('[Socket] Error:', error);
      });
    }

    return this.instance;
  }

  static subscribeShipment(shipmentId: string) {
    const socket = this.connect();
    socket.emit('subscribe:shipment', shipmentId);
  }

  static subscribeVehicle(vehicleId: string) {
    const socket = this.connect();
    socket.emit('subscribe:vehicle', vehicleId);
  }

  static subscribeUser(userId: string) {
    const socket = this.connect();
    socket.emit('subscribe:user', userId);
  }

  static on(event: string, callback: (data: any) => void) {
    const socket = this.connect();
    socket.on(event, callback);
  }

  static disconnect() {
    if (this.instance) {
      this.instance.disconnect();
      this.instance = null;
    }
  }
}
