/**
 * routes/analytics.js
 * Aggregated stats for the dashboard and Applications analytics tab.
 *
 * GET /api/analytics
 */

'use strict';

const express = require('express');
const db = require('../database/db');
const logger = require('../utils/logger');
const { parseArray } = require('../services/scorer');

const router = express.Router();

/**
 * GET /api/analytics
 * Returns a comprehensive analytics payload.
 */
router.get('/', (req, res) => {
  try {
    // ── Totals ────────────────────────────────────────────────────────────
    const totalJobsFetched = db
      .prepare(`SELECT COUNT(*) as cnt FROM jobs`).get().cnt;

    const totalApplied = db
      .prepare(`SELECT COUNT(*) as cnt FROM applications WHERE status != 'Saved'`).get().cnt;

    // ── By status ─────────────────────────────────────────────────────────
    const statusRows = db.prepare(`
      SELECT status, COUNT(*) as cnt FROM applications GROUP BY status
    `).all();
    const byStatus = {};
    for (const r of statusRows) byStatus[r.status] = r.cnt;

    // ── By portal (jobs) ──────────────────────────────────────────────────
    const portalJobRows = db.prepare(`
      SELECT portal, COUNT(*) as cnt FROM jobs GROUP BY portal
    `).all();
    const byPortal = {};
    for (const r of portalJobRows) byPortal[r.portal] = r.cnt;

    // ── Strong matches (grade = 'strong') ───────────────────────────────
    const strongMatchesCount = db.prepare(
      `SELECT COUNT(*) as cnt FROM jobs WHERE grade = 'strong'`
    ).get().cnt;

    // ── By portal (applications) ──────────────────────────────────────────
    const portalAppRows = db.prepare(`
      SELECT portal, COUNT(*) as cnt FROM applications GROUP BY portal
    `).all();
    const byPortalApps = {};
    for (const r of portalAppRows) byPortalApps[r.portal] = r.cnt;

    // ── Top skills in demand (across all job listings) ────────────────────
    const allJobs = db.prepare(`SELECT skills_required FROM jobs`).all();
    const skillCount = {};
    for (const job of allJobs) {
      const skills = parseArray(job.skills_required);
      for (const skill of skills) {
        const key = skill.toLowerCase().trim();
        if (key) skillCount[key] = (skillCount[key] || 0) + 1;
      }
    }
    const topSkillsInDemand = Object.entries(skillCount)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 15)
      .map(([skill, count]) => ({ skill, count }));

    // ── Skills the user is missing (from strong/good match jobs) ─────────
    const gapJobs = db.prepare(
      `SELECT missing_skills FROM jobs WHERE grade IN ('strong','good')`
    ).all();
    const missingCount = {};
    for (const job of gapJobs) {
      const skills = parseArray(job.missing_skills);
      for (const skill of skills) {
        const key = skill.toLowerCase().trim();
        if (key) missingCount[key] = (missingCount[key] || 0) + 1;
      }
    }
    const skillsYouAreMissing = Object.entries(missingCount)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([skill, count]) => ({ skill, count }));

    // ── Response rate ─────────────────────────────────────────────────────
    const responded = db.prepare(`
      SELECT COUNT(*) as cnt FROM applications
      WHERE status IN ('OA','Interview','Offer')
    `).get().cnt;
    const avgResponseRate =
      totalApplied > 0
        ? `${Math.round((responded / totalApplied) * 100)}%`
        : '0%';

    // ── Last fetch ────────────────────────────────────────────────────────
    const lastFetch = db.prepare(
      `SELECT fetched_at FROM fetch_log ORDER BY fetched_at DESC LIMIT 1`
    ).get();

    // ── Applications by day (last 30 days) ───────────────────────────────
    const jobsByDay = db.prepare(`
      SELECT date(applied_date) as day, COUNT(*) as cnt
      FROM applications
      WHERE applied_date >= date('now', '-30 days')
      GROUP BY day
      ORDER BY day ASC
    `).all();

    // ── Funnel data ───────────────────────────────────────────────────────
    const funnel = [
      { stage: 'Applied', count: totalApplied },
      { stage: 'Responded', count: responded },
      { stage: 'Interview', count: byStatus['Interview'] || 0 },
      { stage: 'Offer', count: byStatus['Offer'] || 0 },
    ];

    // ── Average days to response ──────────────────────────────────────────
    const responseTimeRows = db.prepare(`
      SELECT applied_date, interview_date FROM applications
      WHERE status IN ('Interview','Offer') AND applied_date IS NOT NULL AND interview_date IS NOT NULL
    `).all();
    let avgDaysToResponse = null;
    if (responseTimeRows.length > 0) {
      const totalDays = responseTimeRows.reduce((sum, r) => {
        const diff =
          (new Date(r.interview_date) - new Date(r.applied_date)) / (1000 * 60 * 60 * 24);
        return sum + (isNaN(diff) ? 0 : diff);
      }, 0);
      avgDaysToResponse = Math.round(totalDays / responseTimeRows.length);
    }

    // ── Today's digest ────────────────────────────────────────────────────
    const today = new Date().toISOString().slice(0, 10);
    const todayDigest = db.prepare(
      `SELECT summary_json FROM digest_log WHERE date = ?`
    ).get(today);

    res.json({
      totalJobsFetched,
      totalApplied,
      strongMatchesCount,
      byStatus,
      byPortal,
      byPortalApps,
      topSkillsInDemand,
      skillsYouAreMissing,
      avgResponseRate,
      avgDaysToResponse,
      lastFetchTime: lastFetch ? lastFetch.fetched_at : null,
      jobsByDay,
      funnel,
      todayDigest: todayDigest ? JSON.parse(todayDigest.summary_json) : null,
    });
  } catch (err) {
    logger.error('GET /api/analytics failed', err);
    res.status(500).json({ error: 'Failed to fetch analytics' });
  }
});

module.exports = router;
