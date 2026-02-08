import express from 'express';
import cors from 'cors';
import path from 'path';
import db, { migrate, seed } from './db';
import requestsRouter from './routes/requests';
import operatorRouter from './routes/operator';
import adminRouter from './routes/admin';
import type { RequestRow } from './types';

const PORT = parseInt(process.env.PORT || '3456', 10);
const TIMEOUT_CHECK_INTERVAL = 15_000; // 15 seconds

const app = express();

// ── Middleware ────────────────────────────────────────────────────
app.use(cors());
app.use(express.json({ limit: '5mb' }));

// ── Static files (operator dashboard) ────────────────────────────
app.use(express.static(path.join(__dirname, '..', 'public')));

// ── Health check ─────────────────────────────────────────────────
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ── Routes ───────────────────────────────────────────────────────
app.use('/v1/requests', requestsRouter);
app.use('/v1/operator', operatorRouter);
app.use('/v1/admin', adminRouter);

// ── Timeout checker ──────────────────────────────────────────────
function checkTimeouts(): void {
  const now = Date.now();

  const pending = db.prepare(`
    SELECT * FROM requests WHERE status IN ('queued', 'assigned')
  `).all() as RequestRow[];

  for (const req of pending) {
    const createdAt = new Date(req.created_at + 'Z').getTime(); // SQLite stores UTC without Z
    const elapsed = (now - createdAt) / 1000;

    if (elapsed > req.timeout) {
      db.prepare(`
        UPDATE requests
        SET status = 'timeout', error = 'Request timed out', completed_at = datetime('now')
        WHERE id = ? AND status IN ('queued', 'assigned')
      `).run(req.id);

      console.log(`⏰ Request ${req.id} timed out (${elapsed.toFixed(0)}s > ${req.timeout}s)`);
    }
  }
}

// ── Initialize ───────────────────────────────────────────────────
function start(): void {
  // Run migrations
  migrate();
  console.log('✅ Database migrated');

  // Seed defaults
  const seeds = seed();
  if (seeds) {
    console.log('');
    console.log('═══════════════════════════════════════════════════════');
    console.log('  🔑 Default credentials (save these!)');
    console.log('═══════════════════════════════════════════════════════');
    console.log(`  Agent API Key:    ${seeds.apiKey}`);
    console.log(`  Operator Key:     ${seeds.operatorKey}`);
    console.log('═══════════════════════════════════════════════════════');
    console.log('');
  }

  // Start timeout checker
  const timer = setInterval(checkTimeouts, TIMEOUT_CHECK_INTERVAL);

  // Start server
  const server = app.listen(PORT, () => {
    console.log(`🚀 Agency Completion API running on http://localhost:${PORT}`);
    console.log(`   Health: http://localhost:${PORT}/health`);
    console.log('');
    console.log('   Agent endpoints:');
    console.log(`     POST /v1/requests`);
    console.log(`     GET  /v1/requests/:id`);
    console.log(`     POST /v1/requests/:id/cancel`);
    console.log('');
    console.log('   Operator endpoints:');
    console.log(`     GET  /v1/operator/tasks`);
    console.log(`     POST /v1/operator/tasks/:id/claim`);
    console.log(`     POST /v1/operator/tasks/:id/complete`);
    console.log(`     POST /v1/operator/tasks/:id/fail`);
    console.log('');
    console.log('   Admin endpoints:');
    console.log(`     POST /v1/admin/api-keys`);
    console.log(`     POST /v1/admin/operators`);
  });

  // Graceful shutdown
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => {
      console.log(`\n🛑 Received ${signal}, shutting down...`);
      clearInterval(timer);
      server.close(() => {
        db.close();
        console.log('👋 Goodbye');
        process.exit(0);
      });
    });
  }
}

start();
