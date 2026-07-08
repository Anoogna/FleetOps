// src/index.ts
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { connectDB, disconnectDB, prisma } from '@/db/connection';
import { setupTrackingEvents } from '@/socket/tracking.events';
import authRoutes from '@/api/routes/auth';
import shipmentRoutes from '@/api/routes/shipments';
import trackingRoutes from '@/api/routes/tracking';
import simulationRoutes from '@/api/routes/simulation';
import { authenticateToken } from '@/api/middleware/auth';
import { SimulationEngine } from '@/services/simulation.service';

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    methods: ['GET', 'POST'],
  },
});

// Middleware
app.use(cors());
app.use(express.json());

// Request logging
app.use((req: Request, res: Response, next: NextFunction) => {
  console.log(`[API] ${req.method} ${req.path}`);
  next();
});

// Health check
app.get('/health', (req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date() });
});

// API Routes
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/shipments', authenticateToken, shipmentRoutes);
app.use('/api/v1/tracking', authenticateToken, trackingRoutes);
app.use('/api/v1/simulation', authenticateToken, simulationRoutes);

// Socket.IO setup
setupTrackingEvents(io);

// Simulation engine (runs async)
const simulation = new SimulationEngine(io);

// Error handler
app.use(
  (err: Error, req: Request, res: Response, next: NextFunction) => {
    console.error('[Error]', err);
    res.status(500).json({ error: err.message });
  }
);

// Start server
const PORT = process.env.PORT || 5000;

async function start() {
  try {
    await connectDB();

    httpServer.listen(PORT, () => {
      console.log(`✓ Server running on http://localhost:${PORT}`);
      console.log(`✓ WebSocket ready at ws://localhost:${PORT}/tracking`);

      // Start simulation in background
      simulation.start();
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('\n[Shutdown] Gracefully closing...');
  simulation.stop();
  await disconnectDB();
  process.exit(0);
});

start();

// Extend Express Request type globally
declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        email: string;
        role: import('@prisma/client').UserRole;
      };
    }
  }
}
