import { Request, Response, NextFunction } from 'express';
import db from '../db';
import type { ApiKeyRow, OperatorRow } from '../types';

/**
 * Extract Bearer token from Authorization header
 */
function extractBearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim();
}

/**
 * Middleware: authenticate agent via API key
 */
export function agentAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearer(req);
  if (!token) {
    res.status(401).json({ error: 'Missing or invalid Authorization header. Use: Bearer <api_key>' });
    return;
  }

  const row = db.prepare('SELECT * FROM api_keys WHERE key = ? AND active = 1').get(token) as ApiKeyRow | undefined;
  if (!row) {
    res.status(401).json({ error: 'Invalid or inactive API key' });
    return;
  }

  req.apiKey = row;
  next();
}

/**
 * Middleware: authenticate operator via operator key
 */
export function operatorAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearer(req);
  if (!token) {
    res.status(401).json({ error: 'Missing or invalid Authorization header. Use: Bearer <operator_key>' });
    return;
  }

  const row = db.prepare('SELECT * FROM operators WHERE key = ? AND active = 1').get(token) as OperatorRow | undefined;
  if (!row) {
    res.status(401).json({ error: 'Invalid or inactive operator key' });
    return;
  }

  req.operator = row;
  next();
}

/**
 * Middleware: admin auth (uses a simple env-based secret, or accepts any API key for MVP)
 */
export function adminAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearer(req);
  if (!token) {
    res.status(401).json({ error: 'Missing or invalid Authorization header' });
    return;
  }

  const adminSecret = process.env.ADMIN_SECRET;

  // If ADMIN_SECRET is set, require it
  if (adminSecret) {
    if (token !== adminSecret) {
      res.status(403).json({ error: 'Invalid admin credentials' });
      return;
    }
    next();
    return;
  }

  // MVP fallback: accept any valid API key as admin
  const row = db.prepare('SELECT * FROM api_keys WHERE key = ? AND active = 1').get(token) as ApiKeyRow | undefined;
  if (!row) {
    res.status(403).json({ error: 'Invalid admin credentials' });
    return;
  }

  next();
}
