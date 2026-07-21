// src/index.ts
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import { createServer } from 'http';
import { Server } from 'socket.io';
import bcrypt from 'bcryptjs';
import { connectDB, disconnectDB, prisma } from '@/db/connection';
import { setupTrackingEvents } from '@/socket/tracking.events';
import authRoutes from '@/api/routes/auth';
import shipmentRoutes from '@/api/routes/shipments';
import trackingRoutes from '@/api/routes/tracking';
import simulationRoutes from '@/api/routes/simulation';
import notificationRoutes from '@/api/routes/notifications';
import driverRoutes from '@/api/routes/drivers';
import aiRoutes from '@/api/routes/ai';
import { authenticateToken } from '@/api/middleware/auth';
import { SimulationEngine } from '@/services/simulation.service';
import { SocketService } from '@/services/socket.service';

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
app.use('/api/v1/notifications', authenticateToken, notificationRoutes);
app.use('/api/v1/drivers', authenticateToken, driverRoutes);
app.use('/api/v1/ai', authenticateToken, aiRoutes);

// Socket.IO setup
setupTrackingEvents(io);
app.set('io', io);
SocketService.setIO(io);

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

    // Ensure dummy drivers exist near warehouses
    try {
      const driverCount = await prisma.driver.count();
      if (driverCount <= 1) { // 1 is seeded by default script; seed more if <= 1
        console.log('[Startup] Seeding additional dummy drivers near warehouses...');
        const warehouses = await prisma.warehouse.findMany();
        const passwordHash = await bcrypt.hash('driverpassword', 10);
        for (const wh of warehouses) {
          for (let j = 1; j <= 2; j++) {
            const email = `dummy.driver.${wh.id.slice(0, 5)}.${j}@fleetops.com`;
            const existing = await prisma.user.findUnique({ where: { email } });
            if (!existing) {
              const fullName = `Dummy Driver ${j} (${wh.city})`;
              const license = `DL-DUMMY-${wh.id.slice(0, 4)}-${j}-${Date.now().toString().slice(-4)}`;
              const offsetLat = wh.latitude + (Math.random() - 0.5) * 0.04;
              const offsetLon = wh.longitude + (Math.random() - 0.5) * 0.04;

              await prisma.$transaction(async (tx) => {
                const user = await tx.user.create({
                  data: {
                    email,
                    fullName,
                    passwordHash,
                    role: 'DRIVER',
                    phone: `+91-9999900${j}`,
                  },
                });
                await tx.driver.create({
                  data: {
                    userId: user.id,
                    licenseNumber: license,
                    status: 'AVAILABLE',
                    currentLatitude: offsetLat,
                    currentLongitude: offsetLon,
                  },
                });
              });
            }
          }
        }
        console.log('[Startup] Dummy drivers seeded successfully.');
      }
    } catch (dbErr) {
      console.warn('[Startup] Database seeding check skipped or failed:', dbErr);
    }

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
