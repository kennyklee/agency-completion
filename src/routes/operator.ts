import { Router, Request, Response } from 'express';
import db from '../db';
import { operatorAuth } from '../middleware/auth';
import type { RequestRow } from '../types';

const router = Router();

// All routes require operator auth
router.use(operatorAuth);

// ── GET /v1/operator/tasks — List available tasks ────────────────
router.get('/tasks', (req: Request, res: Response): void => {
  const { type, limit: rawLimit } = req.query;
  const limit = Math.min(Math.max(parseInt(rawLimit as string, 10) || 50, 1), 200);

  let sql = `SELECT * FROM requests WHERE status = 'queued'`;
  const params: any[] = [];

  if (type && typeof type === 'string') {
    sql += ` AND type = ?`;
    params.push(type);
  }

  sql += ` ORDER BY
    CASE priority
      WHEN 'urgent' THEN 0
      WHEN 'high'   THEN 1
      WHEN 'normal' THEN 2
      WHEN 'low'    THEN 3
    END ASC,
    created_at ASC
  LIMIT ?`;
  params.push(limit);

  const rows = db.prepare(sql).all(...params) as RequestRow[];

  res.json({
    tasks: rows.map((r) => ({
      id: r.id,
      type: r.type,
      url: r.url,
      instructions: r.instructions,
      screenshot: r.screenshot,
      priority: r.priority,
      timeout: r.timeout,
      created_at: r.created_at,
      metadata: r.metadata ? JSON.parse(r.metadata) : null,
    })),
    count: rows.length,
  });
});

// ── POST /v1/operator/tasks/:id/claim — Claim a task ────────────
router.post('/tasks/:id/claim', (req: Request, res: Response): void => {
  const row = db.prepare('SELECT * FROM requests WHERE id = ?').get(req.params.id) as RequestRow | undefined;

  if (!row) {
    res.status(404).json({ error: 'Task not found' });
    return;
  }

  if (row.status !== 'queued') {
    res.status(409).json({
      error: `Task is already '${row.status}'. Only 'queued' tasks can be claimed.`,
    });
    return;
  }

  db.prepare(`
    UPDATE requests
    SET status = 'assigned', operator_id = ?, assigned_at = datetime('now')
    WHERE id = ? AND status = 'queued'
  `).run(req.operator!.id, row.id);

  const updated = db.prepare('SELECT * FROM requests WHERE id = ?').get(row.id) as RequestRow;

  // Verify the claim succeeded (race condition guard)
  if (updated.operator_id !== req.operator!.id) {
    res.status(409).json({ error: 'Task was claimed by another operator' });
    return;
  }

  res.json({
    id: updated.id,
    type: updated.type,
    url: updated.url,
    instructions: updated.instructions,
    screenshot: updated.screenshot,
    priority: updated.priority,
    timeout: updated.timeout,
    status: updated.status,
    assigned_at: updated.assigned_at,
    metadata: updated.metadata ? JSON.parse(updated.metadata) : null,
  });
});

// ── POST /v1/operator/tasks/:id/complete — Submit completion ─────
router.post('/tasks/:id/complete', (req: Request, res: Response): void => {
  const { result, screenshot, notes } = req.body;

  const row = db.prepare('SELECT * FROM requests WHERE id = ?').get(req.params.id) as RequestRow | undefined;

  if (!row) {
    res.status(404).json({ error: 'Task not found' });
    return;
  }

  if (row.status !== 'assigned') {
    res.status(409).json({ error: `Task is '${row.status}', not 'assigned'. Cannot complete.` });
    return;
  }

  if (row.operator_id !== req.operator!.id) {
    res.status(403).json({ error: 'This task is not assigned to you' });
    return;
  }

  const resultPayload = JSON.stringify({ result: result || null, screenshot: screenshot || null, notes: notes || null });

  db.prepare(`
    UPDATE requests
    SET status = 'completed', result = ?, completed_at = datetime('now')
    WHERE id = ?
  `).run(resultPayload, row.id);

  // Increment operator stats
  db.prepare(`
    UPDATE operators SET tasks_completed = tasks_completed + 1 WHERE id = ?
  `).run(req.operator!.id);

  res.json({ id: row.id, status: 'completed' });
});

// ── POST /v1/operator/tasks/:id/fail — Mark as failed ───────────
router.post('/tasks/:id/fail', (req: Request, res: Response): void => {
  const { reason } = req.body;

  const row = db.prepare('SELECT * FROM requests WHERE id = ?').get(req.params.id) as RequestRow | undefined;

  if (!row) {
    res.status(404).json({ error: 'Task not found' });
    return;
  }

  if (row.status !== 'assigned') {
    res.status(409).json({ error: `Task is '${row.status}', not 'assigned'. Cannot fail.` });
    return;
  }

  if (row.operator_id !== req.operator!.id) {
    res.status(403).json({ error: 'This task is not assigned to you' });
    return;
  }

  db.prepare(`
    UPDATE requests
    SET status = 'failed', error = ?, completed_at = datetime('now')
    WHERE id = ?
  `).run(reason || 'No reason provided', row.id);

  res.json({ id: row.id, status: 'failed' });
});

export default router;
