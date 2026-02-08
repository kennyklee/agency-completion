import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import db from '../db';
import { agentAuth } from '../middleware/auth';
import type { RequestRow, RequestType, RequestPriority } from '../types';

const router = Router();

// All routes require agent auth
router.use(agentAuth);

// ── POST /v1/requests — Create a completion request ──────────────
router.post('/', (req: Request, res: Response): void => {
  const { type, url, instructions, timeout, priority, screenshot, webhook_url, metadata } = req.body;

  // Validate required fields
  if (!type || !url) {
    res.status(400).json({ error: 'Missing required fields: type, url' });
    return;
  }

  const validTypes: RequestType[] = ['captcha', 'signup', 'verification', 'login', 'form_fill', 'custom'];
  if (!validTypes.includes(type)) {
    res.status(400).json({ error: `Invalid type. Must be one of: ${validTypes.join(', ')}` });
    return;
  }

  const validPriorities: RequestPriority[] = ['low', 'normal', 'high', 'urgent'];
  const prio: RequestPriority = priority && validPriorities.includes(priority) ? priority : 'normal';

  const id = uuidv4();
  const timeoutSec = typeof timeout === 'number' && timeout > 0 ? timeout : 300;

  const stmt = db.prepare(`
    INSERT INTO requests (id, type, url, instructions, screenshot, status, priority, timeout, api_key_id, webhook_url, metadata)
    VALUES (?, ?, ?, ?, ?, 'queued', ?, ?, ?, ?, ?)
  `);

  stmt.run(
    id,
    type,
    url,
    instructions || '',
    screenshot || null,
    prio,
    timeoutSec,
    req.apiKey!.id,
    webhook_url || null,
    metadata ? JSON.stringify(metadata) : null
  );

  const created = db.prepare('SELECT * FROM requests WHERE id = ?').get(id) as RequestRow;

  res.status(201).json({
    id: created.id,
    type: created.type,
    url: created.url,
    instructions: created.instructions,
    status: created.status,
    priority: created.priority,
    timeout: created.timeout,
    created_at: created.created_at,
    webhook_url: created.webhook_url,
    metadata: created.metadata ? JSON.parse(created.metadata) : null,
  });
});

// ── GET /v1/requests/:id — Get request status ───────────────────
router.get('/:id', (req: Request, res: Response): void => {
  const row = db.prepare(
    'SELECT * FROM requests WHERE id = ? AND api_key_id = ?'
  ).get(req.params.id, req.apiKey!.id) as RequestRow | undefined;

  if (!row) {
    res.status(404).json({ error: 'Request not found' });
    return;
  }

  res.json({
    id: row.id,
    type: row.type,
    url: row.url,
    instructions: row.instructions,
    screenshot: row.screenshot,
    status: row.status,
    priority: row.priority,
    timeout: row.timeout,
    operator_id: row.operator_id,
    created_at: row.created_at,
    assigned_at: row.assigned_at,
    completed_at: row.completed_at,
    result: row.result ? JSON.parse(row.result) : null,
    error: row.error,
    webhook_url: row.webhook_url,
    metadata: row.metadata ? JSON.parse(row.metadata) : null,
  });
});

// ── POST /v1/requests/:id/cancel — Cancel a request ─────────────
router.post('/:id/cancel', (req: Request, res: Response): void => {
  const row = db.prepare(
    'SELECT * FROM requests WHERE id = ? AND api_key_id = ?'
  ).get(req.params.id, req.apiKey!.id) as RequestRow | undefined;

  if (!row) {
    res.status(404).json({ error: 'Request not found' });
    return;
  }

  if (row.status !== 'queued' && row.status !== 'assigned') {
    res.status(409).json({
      error: `Cannot cancel request in '${row.status}' status. Only 'queued' or 'assigned' requests can be cancelled.`,
    });
    return;
  }

  db.prepare(`
    UPDATE requests SET status = 'cancelled', completed_at = datetime('now') WHERE id = ?
  `).run(row.id);

  res.json({ id: row.id, status: 'cancelled' });
});

export default router;
