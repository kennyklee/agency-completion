import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import db from '../db';
import { adminAuth } from '../middleware/auth';

const router = Router();

// All routes require admin auth
router.use(adminAuth);

// ── POST /v1/admin/api-keys — Create a new API key ──────────────
router.post('/api-keys', (req: Request, res: Response): void => {
  const { name } = req.body;

  if (!name || typeof name !== 'string') {
    res.status(400).json({ error: 'Missing required field: name' });
    return;
  }

  const id = uuidv4();
  const key = `ak_${uuidv4().replace(/-/g, '')}`;

  db.prepare(`
    INSERT INTO api_keys (id, key, name) VALUES (?, ?, ?)
  `).run(id, key, name.trim());

  res.status(201).json({
    id,
    key,
    name: name.trim(),
    message: 'Store this key securely — it cannot be retrieved later.',
  });
});

// ── POST /v1/admin/operators — Register a new operator ───────────
router.post('/operators', (req: Request, res: Response): void => {
  const { name } = req.body;

  if (!name || typeof name !== 'string') {
    res.status(400).json({ error: 'Missing required field: name' });
    return;
  }

  const id = uuidv4();
  const key = `op_${uuidv4().replace(/-/g, '')}`;

  db.prepare(`
    INSERT INTO operators (id, key, name) VALUES (?, ?, ?)
  `).run(id, key, name.trim());

  res.status(201).json({
    id,
    key,
    name: name.trim(),
    message: 'Store this key securely — it cannot be retrieved later.',
  });
});

export default router;
