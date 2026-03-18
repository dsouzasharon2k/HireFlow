/**
 * server/index.js
 * HireFlow Express server entry point.
 *
 * Mounts all API routes, serves the React build in production,
 * and starts the background scheduler.
 *
 * Start with: npm start
 * Dev mode:   npm run dev  (Vite dev server on :5173)
 */

'use strict';

const express = require('express');
const cors = require('cors');
const path = require('path');
const logger = require('./utils/logger');

// DB must be imported before routes (initialises schema)
require('./database/db');

// Routes
const jobsRouter = require('./routes/jobs');
const applicationsRouter = require('./routes/applications');
const profileRouter = require('./routes/profile');
const analyticsRouter = require('./routes/analytics');
const fetchRouter = require('./routes/fetch');
const researchRouter = require('./routes/research');
const coverRouter = require('./routes/coverletter');

const app = express();
const PORT = process.env.PORT || 3000;

// ── Middleware ──────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

// Request logger (dev only)
if (process.env.NODE_ENV === 'development') {
  app.use((req, _res, next) => {
    logger.debug(`${req.method} ${req.path}`);
    next();
  });
}

// ── API Routes ──────────────────────────────────────────────────────────────
app.use('/api/jobs', jobsRouter);
app.use('/api/applications', applicationsRouter);
app.use('/api/profile', profileRouter);
app.use('/api/analytics', analyticsRouter);
app.use('/api/fetch', fetchRouter);
app.use('/api/research', researchRouter);
app.use('/api/cover', coverRouter);

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ── Serve React build (production) ──────────────────────────────────────────
const CLIENT_DIST = path.join(__dirname, '../client/dist');
const fs = require('fs');

if (fs.existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST));
  // All non-API routes return index.html (React Router handles them)
  app.get('*', (req, res) => {
    if (req.path.startsWith('/api')) return res.status(404).json({ error: 'Not found' });
    res.sendFile(path.join(CLIENT_DIST, 'index.html'));
  });
} else {
  // Build not present — show helpful message for any non-API route
  const noBuildHtml = `
    <h2>HireFlow API is running</h2>
    <p>Frontend not built yet. Run <code>npm run build</code> then restart,
    or run <code>npm run dev</code> for development mode (Vite on :5173).</p>
    <p><a href="/api/health">API Health</a></p>
  `;
  app.get('/', (_req, res) => {
    res.send(noBuildHtml);
  });
  app.get('*', (req, res) => {
    if (req.path.startsWith('/api')) return res.status(404).json({ error: 'Not found' });
    res.send(noBuildHtml);
  });
}

// ── Start server ─────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  logger.info(`HireFlow running at http://localhost:${PORT}`);
  logger.info(`Database: ${require('os').homedir()}/hireflow/hireflow.db`);

  // Start background scheduler AFTER server is up
  const { startScheduler } = require('./services/scheduler');
  startScheduler();
  logger.info('Background scheduler started');
});

// ── Graceful shutdown ────────────────────────────────────────────────────────
process.on('SIGINT', () => {
  logger.info('Shutting down HireFlow...');
  const { stopScheduler } = require('./services/scheduler');
  stopScheduler();
  process.exit(0);
});

process.on('uncaughtException', (err) => {
  logger.error('Uncaught exception', err);
});

process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled rejection', reason);
});
