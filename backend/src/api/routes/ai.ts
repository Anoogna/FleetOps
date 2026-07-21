import { Router, Request, Response } from 'express';
import { AIAgentEngine } from '../../ai/agent.service.js';

const router = Router();

/**
 * POST /api/v1/ai/command
 * Process voice or text natural language AI command.
 */
router.post('/command', async (req: Request, res: Response) => {
  try {
    const { prompt } = req.body;

    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      return res.status(400).json({ error: 'Command prompt string is required' });
    }

    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized user session' });
    }

    const response = await AIAgentEngine.processCommand(
      prompt,
      req.user.id,
      req.user.role
    );

    return res.json(response);
  } catch (error: any) {
    console.error('[AI Route Error]', error);
    return res.status(500).json({
      error: 'Failed to process AI command',
      details: error?.message || 'Internal error',
    });
  }
});

export default router;
