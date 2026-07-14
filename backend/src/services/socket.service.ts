import { Server } from 'socket.io';

export class SocketService {
  private static io: Server | null = null;

  static setIO(io: Server) {
    this.io = io;
    console.log('[SocketService] Socket.IO server registered');
  }

  static getIO(): Server {
    if (!this.io) {
      throw new Error('Socket.IO not initialized on SocketService');
    }
    return this.io;
  }

  static broadcastShipmentListUpdate() {
    if (this.io) {
      console.log('[SocketService] Broadcasting shipment:list:update');
      this.io.of('/tracking').emit('shipment:list:update');
    }
  }

  static broadcastShipmentUpdate(shipmentId: string, data: any) {
    if (this.io) {
      console.log(`[SocketService] Broadcasting shipment:updated to room shipment:${shipmentId}`);
      this.io.of('/tracking').to(`shipment:${shipmentId}`).emit('shipment:updated', data);
    }
  }

  static broadcastNotification(recipientId: string, notification: any) {
    if (this.io) {
      console.log(`[SocketService] Broadcasting notification to room user:${recipientId}`);
      this.io.of('/tracking').to(`user:${recipientId}`).emit('notification', notification);
    }
  }
}
