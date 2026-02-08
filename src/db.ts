import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'agency.db');

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const db = new Database(DB_PATH);

// Enable WAL mode for better concurrent reads
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// ── Migrations ───────────────────────────────────────────────────
export function migrate(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS api_keys (
      id          TEXT PRIMARY KEY,
      key         TEXT NOT NULL UNIQUE,
      name        TEXT NOT NULL,
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      active      INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS operators (
      id               TEXT PRIMARY KEY,
      key              TEXT NOT NULL UNIQUE,
      name             TEXT NOT NULL,
      created_at       TEXT NOT NULL DEFAULT (datetime('now')),
      active           INTEGER NOT NULL DEFAULT 1,
      tasks_completed  INTEGER NOT NULL DEFAULT 0,
      earnings         REAL NOT NULL DEFAULT 0.0
    );

    CREATE TABLE IF NOT EXISTS requests (
      id            TEXT PRIMARY KEY,
      type          TEXT NOT NULL,
      url           TEXT NOT NULL,
      instructions  TEXT NOT NULL DEFAULT '',
      screenshot    TEXT,
      status        TEXT NOT NULL DEFAULT 'queued',
      priority      TEXT NOT NULL DEFAULT 'normal',
      timeout       INTEGER NOT NULL DEFAULT 300,
      api_key_id    TEXT NOT NULL,
      operator_id   TEXT,
      created_at    TEXT NOT NULL DEFAULT (datetime('now')),
      assigned_at   TEXT,
      completed_at  TEXT,
      result        TEXT,
      error         TEXT,
      webhook_url   TEXT,
      metadata      TEXT,
      FOREIGN KEY (api_key_id) REFERENCES api_keys(id),
      FOREIGN KEY (operator_id) REFERENCES operators(id)
    );

    CREATE INDEX IF NOT EXISTS idx_requests_status ON requests(status);
    CREATE INDEX IF NOT EXISTS idx_requests_type   ON requests(type);
    CREATE INDEX IF NOT EXISTS idx_requests_api_key ON requests(api_key_id);
  `);
}

// ── Seed defaults ────────────────────────────────────────────────
export function seed(): { apiKey: string; operatorKey: string } | null {
  const existingKey = db.prepare('SELECT COUNT(*) as count FROM api_keys').get() as { count: number };

  if (existingKey.count > 0) return null;

  const apiKeyId = uuidv4();
  const apiKey = `ak_${uuidv4().replace(/-/g, '')}`;
  const operatorId = uuidv4();
  const operatorKey = `op_${uuidv4().replace(/-/g, '')}`;

  db.prepare(`
    INSERT INTO api_keys (id, key, name) VALUES (?, ?, ?)
  `).run(apiKeyId, apiKey, 'Default Agent');

  db.prepare(`
    INSERT INTO operators (id, key, name) VALUES (?, ?, ?)
  `).run(operatorId, operatorKey, 'Default Operator');

  return { apiKey, operatorKey };
}

export default db;
