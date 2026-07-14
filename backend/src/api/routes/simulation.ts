import { Router } from 'express';
import { SimulationEngine } from '@/services/simulation.service';
import { prisma } from '@/db/connection';

const router = Router();

// GET /api/v1/simulation/:id/state
router.get('/:id/state', async (req, res) => {
  try {
    const engine = SimulationEngine.instance;
    if (!engine) {
      return res.status(500).json({ error: 'Simulation engine is not initialized' });
    }
    const state = engine.getOrCreateSimulation(req.params.id);
    res.json(state);
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

// POST /api/v1/simulation/:id/toggle
router.post('/:id/toggle', async (req, res) => {
  try {
    const { auto } = req.body;
    const engine = SimulationEngine.instance;
    if (!engine) {
      return res.status(500).json({ error: 'Simulation engine is not initialized' });
    }
    engine.setAutoMode(req.params.id, Boolean(auto));
    res.json(engine.getOrCreateSimulation(req.params.id));
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

// POST /api/v1/simulation/:id/step
router.post('/:id/step', async (req, res) => {
  try {
    const { step = 10 } = req.body;
    const engine = SimulationEngine.instance;
    if (!engine) {
      return res.status(500).json({ error: 'Simulation engine is not initialized' });
    }
    await engine.triggerManualStep(req.params.id, Number(step));
    res.json(engine.getOrCreateSimulation(req.params.id));
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

// POST /api/v1/simulation/:id/delay
router.post('/:id/delay', async (req, res) => {
  try {
    const { minutes = 10 } = req.body;
    const engine = SimulationEngine.instance;
    if (!engine) {
      return res.status(500).json({ error: 'Simulation engine is not initialized' });
    }
    await engine.triggerTrafficDelay(req.params.id, Number(minutes));
    res.json(engine.getOrCreateSimulation(req.params.id));
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

// POST /api/v1/simulation/:id/reset
router.post('/:id/reset', async (req, res) => {
  try {
    const engine = SimulationEngine.instance;
    if (!engine) {
      return res.status(500).json({ error: 'Simulation engine is not initialized' });
    }
    engine.resetSimulation(req.params.id);
    
    // Reset shipment status to ASSIGNED if it's active
    const shipment = await prisma.shipment.findUnique({ where: { id: req.params.id } });
    if (shipment && shipment.status !== 'PENDING' && shipment.status !== 'DELIVERED') {
      await prisma.shipment.update({
        where: { id: req.params.id },
        data: { status: 'ASSIGNED' }
      });
    }

    res.json({ success: true });
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
  }
});

export default router;
