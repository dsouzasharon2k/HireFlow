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
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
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
const systemRouter = require('./routes/system');
const { authGate } = require('./middleware/authGate');

const app = express();
const PORT = process.env.PORT || 3000;

const allowedOrigins = (process.env.ALLOWED_ORIGINS || 'http://localhost:3000,http://localhost:5173')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const strictLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 12,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Try again shortly.', code: 'RATE_LIMITED' },
});

const mediumLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Try again shortly.', code: 'RATE_LIMITED' },
});

// ── Middleware ──────────────────────────────────────────────────────────────
app.use(helmet({
  contentSecurityPolicy: false, // Keep disabled for local dev simplicity.
  crossOriginEmbedderPolicy: false,
}));
app.use(cors({
  origin(origin, cb) {
    if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
    return cb(new Error('Origin not allowed by CORS'));
  },
}));
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));
app.disable('x-powered-by');

// Lightweight performance observability for API routes.
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    if (!req.path.startsWith('/api')) return;
    const elapsed = Date.now() - start;
    const level = elapsed > 1200 ? 'warn' : 'debug';
    logger[level](`${req.method} ${req.path} ${res.statusCode} ${elapsed}ms`);
  });
  next();
});

// Request logger (dev only)
if (process.env.NODE_ENV === 'development') {
  app.use((req, _res, next) => {
    logger.debug(`${req.method} ${req.path}`);
    next();
  });
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Optional auth gate for local/private deployments.
// Keep health endpoint public so monitoring can still work.
app.use('/api', authGate);

// ── API Routes ──────────────────────────────────────────────────────────────
app.use('/api/jobs', jobsRouter);
app.use('/api/applications', applicationsRouter);
app.use('/api/profile', profileRouter);
app.use('/api/analytics', analyticsRouter);
app.use('/api/fetch', strictLimiter, fetchRouter);
app.use('/api/research', mediumLimiter, researchRouter);
app.use('/api/cover', mediumLimiter, coverRouter);
app.use('/api/system', mediumLimiter, systemRouter);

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

// Centralized error handler to avoid leaking internals.
app.use((err, _req, res, _next) => {
  logger.error('Unhandled request error', err);
  const status = err?.statusCode || (err?.message?.includes('CORS') ? 403 : 500);
  res.status(status).json({
    error: status >= 500 ? 'Internal server error' : err.message || 'Request failed',
    code: status >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR',
  });
});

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
