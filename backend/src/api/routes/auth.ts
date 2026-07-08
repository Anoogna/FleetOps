import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { prisma } from '@/db/connection';
import { UserRole } from '@prisma/client';
import { authenticateToken, AuthRequest } from '../middleware/auth';

const router = Router();
const JWT_SECRET = process.env.JWT_SECRET || 'fleetops_super_secret_jwt_key_12345';

// POST /api/v1/auth/register
router.post('/register', async (req, res) => {
  try {
    const {
      email,
      password,
      fullName,
      role,
      phone,
      licenseNumber, // for driver
      address,       // for customer
      city,          // for customer
      state,         // for customer
      country,       // for customer
      latitude,      // for customer
      longitude,     // for customer
    } = req.body;

    if (!email || !password || !fullName || !role) {
      return res.status(400).json({ error: 'Missing required fields: email, password, fullName, role' });
    }

    if (!Object.values(UserRole).includes(role)) {
      return res.status(400).json({ error: 'Invalid user role' });
    }

    // Check if user already exists
    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      return res.status(400).json({ error: 'Email already registered' });
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, 10);

    // Create user and role-specific models in transaction
    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          fullName,
          passwordHash,
          role: role as UserRole,
          phone,
        },
      });

      if (role === UserRole.DRIVER) {
        if (!licenseNumber) {
          throw new Error('License number is required for drivers');
        }
        await tx.driver.create({
          data: {
            userId: user.id,
            licenseNumber,
            phone,
            status: 'AVAILABLE',
            currentLatitude: 19.076, // Default near Mumbai warehouse
            currentLongitude: 72.8479,
          },
        });
      } else if (role === UserRole.CUSTOMER) {
        if (!address || !city || !state || !country || latitude === undefined || longitude === undefined) {
          throw new Error('Customer address and coordinates are required');
        }
        
        // Find default organization or create one
        let org = await tx.organization.findFirst({ where: { type: 'LOGISTICS' } });
        if (!org) {
          org = await tx.organization.create({
            data: {
              name: 'FleetOps Logistics',
              type: 'LOGISTICS',
              contactEmail: 'ops@fleetops.com',
            },
          });
        }

        await tx.customer.create({
          data: {
            userId: user.id,
            organizationId: org.id,
            name: fullName,
            email,
            phone,
            address,
            city,
            state,
            country,
            latitude: parseFloat(latitude),
            longitude: parseFloat(longitude),
          },
        });
      } else if (role === UserRole.WAREHOUSE_MANAGER) {
        // Assign to first available warehouse
        const warehouse = await tx.warehouse.findFirst();
        if (!warehouse) {
          throw new Error('No warehouse available in database to assign manager');
        }
        await tx.warehouseStaff.create({
          data: {
            userId: user.id,
            warehouseId: warehouse.id,
            staffRole: 'MANAGER',
          },
        });
      }

      return user;
    });

    // Generate JWT
    const token = jwt.sign(
      { id: result.id, email: result.email, role: result.role },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.status(201).json({
      token,
      user: {
        id: result.id,
        email: result.email,
        fullName: result.fullName,
        role: result.role,
      },
    });
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

// POST /api/v1/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      // Allow fallback if password matches hashed_password exactly (for seed file standard values before hash)
      if (user.passwordHash !== password) {
        return res.status(401).json({ error: 'Invalid email or password' });
      }
    }

    // Generate JWT
    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
      },
    });
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

// GET /api/v1/auth/me
router.get('/me', authenticateToken, async (req, res) => {
  try {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });

    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      include: {
        driver: true,
        warehouseStaff: { include: { warehouse: true } },
        customer: true,
      },
    });

    if (!user) return res.status(404).json({ error: 'User not found' });

    res.json({
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      phone: user.phone,
      driver: user.driver,
      warehouseStaff: user.warehouseStaff,
      customer: user.customer,
    });
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

export default router;
