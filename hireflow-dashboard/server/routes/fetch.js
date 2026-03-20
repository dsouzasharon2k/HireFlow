/**
 * routes/fetch.js
 * Manual job fetch trigger and status endpoints.
 *
 * POST /api/fetch/now    — trigger immediate scrape
 * GET  /api/fetch/status — last N fetch log entries
 */

'use strict';

const express = require('express');
const { z } = require('zod');
const db = require('../database/db');
const logger = require('../utils/logger');
const { triggerFetch, getFetchInProgress } = require('../services/scheduler');
const { validate } = require('../middleware/validate');

const router = express.Router();

/**
 * POST /api/fetch/now
 * Starts a scrape in the background and returns immediately.
 */
router.post('/now', (req, res) => {
  logger.info('Manual fetch triggered via API');
  logger.info('Audit: manual background fetch requested');
  // Fire-and-forget — don't block the HTTP response
  triggerFetch().catch((err) => logger.error('Manual fetch error', err));
  res.json({ status: 'started', message: 'Fetching jobs from all portals in the background...' });
});

const statusQuerySchema = z.object({
  body: z.object({}).passthrough(),
  params: z.object({}).passthrough(),
  query: z.object({}).passthrough(),
});

/**
 * GET /api/fetch/status
 * Returns the last 20 fetch log entries (5 portals × 4 runs).
 */
router.get('/status', validate(statusQuerySchema), (req, res) => {
  try {
    const logs = db.prepare(`
      SELECT portal, jobs_found, jobs_new, status, error_message, fetched_at
      FROM fetch_log
      ORDER BY fetched_at DESC
      LIMIT 20
    `).all();

    // Also return a per-portal last-run summary
    const latest = db.prepare(`
      SELECT portal, jobs_found, jobs_new, status, fetched_at
      FROM fetch_log
      WHERE id IN (
        SELECT MAX(id) FROM fetch_log GROUP BY portal
      )
    `).all();

    res.json({ logs, latest, fetchInProgress: getFetchInProgress() });
  } catch (err) {
    logger.error('GET /api/fetch/status failed', err);
    res.status(500).json({ error: 'Failed to fetch status' });
  }
});

module.exports = router;
