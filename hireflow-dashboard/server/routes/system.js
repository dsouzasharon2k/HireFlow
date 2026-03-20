'use strict';

const express = require('express');
const os = require('os');
const { z } = require('zod');
const db = require('../database/db');
const logger = require('../utils/logger');
const { validate } = require('../middleware/validate');
const { getFetchInProgress } = require('../services/scheduler');

const router = express.Router();

const cleanupSchema = z.object({
  params: z.object({}).passthrough(),
  query: z.object({}).passthrough(),
  body: z.object({
    cacheOlderThanDays: z.number().int().min(1).max(365).default(30),
    fetchLogOlderThanDays: z.number().int().min(1).max(365).default(30),
  }),
});

router.get('/diagnostics', (_req, res) => {
  try {
    const profile = db.prepare(`SELECT notifications_enabled, scraper_schedule FROM profile WHERE id = 1`).get() || {};
    const health = db.prepare(`SELECT COUNT(*) as cnt FROM jobs`).get();
    const lastFetch = db.prepare(`SELECT fetched_at, status, portal FROM fetch_log ORDER BY id DESC LIMIT 1`).get();
    const queue = db.prepare(`SELECT COUNT(*) as cnt FROM bulk_queue WHERE status = 'pending'`).get();
    const followups = db.prepare(`
      SELECT COUNT(*) as cnt FROM applications
      WHERE status = 'Applied'
      AND (
        (remind_3d <= ? AND remind_sent_3d = 0) OR
        (remind_7d <= ? AND remind_sent_7d = 0) OR
        (remind_14d <= ? AND remind_sent_14d = 0)
      )
    `).get(Date.now(), Date.now(), Date.now());

    const portalRows = db.prepare(`
      SELECT portal, status, jobs_found, jobs_new, fetched_at
      FROM fetch_log
      ORDER BY id DESC
      LIMIT 200
    `).all();

    const byPortal = {};
    for (const row of portalRows) {
      if (!byPortal[row.portal]) byPortal[row.portal] = [];
      byPortal[row.portal].push(row);
    }
    const portalHealth = Object.entries(byPortal).map(([portal, rows]) => {
      const sample = rows.slice(0, 10);
      const successCount = sample.filter((r) => r.status === 'success').length;
      let zeroYieldStreak = 0;
      for (const r of sample) {
        if (Number(r.jobs_found || 0) === 0 || r.status === 'error') zeroYieldStreak += 1;
        else break;
      }
      const last = sample[0] || null;
      return {
        portal,
        sampleSize: sample.length,
        successRatePct: sample.length > 0 ? Math.round((successCount / sample.length) * 100) : 0,
        zeroYieldStreak,
        lastStatus: last?.status || null,
        lastJobsFound: Number(last?.jobs_found || 0),
        lastFetchedAt: last?.fetched_at || null,
      };
    }).sort((a, b) => a.portal.localeCompare(b.portal));

    const scraperTodo = portalHealth
      .filter((p) => p.lastJobsFound === 0 || p.lastStatus === 'error' || p.zeroYieldStreak >= 2)
      .map((p) => ({
        portal: p.portal,
        reason:
          p.lastStatus === 'error'
            ? 'Last run failed'
            : p.zeroYieldStreak >= 2
            ? `Zero-yield streak ${p.zeroYieldStreak}`
            : 'Last run returned 0 jobs',
      }));

    res.json({
      timestamp: new Date().toISOString(),
      platform: { node: process.version, os: `${os.platform()} ${os.release()}` },
      env: {
        authGateEnabled: process.env.APP_PASSWORD ? 1 : 0,
        allowedOriginsConfigured: !!process.env.ALLOWED_ORIGINS,
        encryptionSecretFromEnv: !!process.env.HIREFLOW_SECRET,
      },
      runtime: {
        fetchInProgress: getFetchInProgress(),
        scraperSchedule: profile.scraper_schedule || '6h',
        notificationsEnabled: profile.notifications_enabled === 1 ? 1 : 0,
      },
      data: {
        jobsCount: health.cnt || 0,
        pendingQueue: queue.cnt || 0,
        pendingFollowups: followups.cnt || 0,
      },
      portalHealth,
      scraperTodo,
      lastFetch: lastFetch || null,
      logPath: logger.logPath,
    });
  } catch (err) {
    logger.error('GET /api/system/diagnostics failed', err);
    res.status(500).json({ error: 'Failed to load diagnostics', code: 'DIAGNOSTICS_FAILED' });
  }
});

router.post('/cleanup', validate(cleanupSchema), (req, res) => {
  try {
    const { cacheOlderThanDays, fetchLogOlderThanDays } = req.body;
    const cacheResult = db.prepare(`
      DELETE FROM company_cache WHERE fetched_at < datetime('now', '-' || ? || ' days')
    `).run(cacheOlderThanDays);
    const logResult = db.prepare(`
      DELETE FROM fetch_log WHERE fetched_at < datetime('now', '-' || ? || ' days')
    `).run(fetchLogOlderThanDays);

    logger.info('Audit: manual cleanup executed', { cacheOlderThanDays, fetchLogOlderThanDays });
    res.json({
      message: 'Cleanup completed',
      deleted: {
        companyCache: cacheResult.changes || 0,
        fetchLog: logResult.changes || 0,
      },
    });
  } catch (err) {
    logger.error('POST /api/system/cleanup failed', err);
    res.status(500).json({ error: 'Cleanup failed', code: 'CLEANUP_FAILED' });
  }
});

module.exports = router;

