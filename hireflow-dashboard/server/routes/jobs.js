/**
 * routes/jobs.js
 * Job listing endpoints.
 *
 * GET  /api/jobs            — filtered, paginated list
 * GET  /api/jobs/:id        — single job with full description
 * POST /api/jobs/:id/save   — save job to applications (status=Saved)
 */

'use strict';

const express = require('express');
const db = require('../database/db');
const logger = require('../utils/logger');
const { scoreJob, analyzeJD, parseArray } = require('../services/scorer');

const router = express.Router();

/**
 * Cleans a single string field:
 *  - strips all URLs
 *  - strips box-drawing / emoji / numbered-list chars
 *  - collapses whitespace
 *  - caps at maxLen
 */
function cleanField(str, maxLen = 200) {
  if (!str) return str;
  return str
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[\u2500-\u259F\u25A0-\u25FF]/g, '')          // box-drawing / block chars
    .replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}]/gu, '') // emoji
    .replace(/[①②③④⑤⑥⑦⑧⑨⑩]|[1-9]️⃣/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, maxLen);
}

/**
 * Sanitizes title/company/location/salary/experience for display.
 * Only trims fields that are suspiciously long (contain message blobs).
 */
function sanitizeJob(j) {
  const title   = cleanField(j.title,    90)  || j.title?.slice(0, 90)  || '';
  const company = cleanField(j.company,  60)  || j.company?.slice(0, 60) || 'Unknown';
  // Location: cut at common message-body sentinels
  const rawLoc = (j.location || '').split(/(?:bond|deadline|salary|for more|regards|placement|🎓|💰|📞|\n)/i)[0];
  const location = cleanField(rawLoc, 100);
  const salary   = cleanField((j.salary   || '').split(/\n/)[0], 60);
  const experience_required = cleanField((j.experience_required || '').split(/\n/)[0], 60);

  return { ...j, title, company, location, salary, experience_required };
}

/**
 * GET /api/jobs
 * Query params:
 *   portal     — naukri|linkedin|internshala|foundit|cutshort|indeed|glassdoor
 *   grade      — strong|good|weak
 *   traffic    — green|yellow|red
 *   status     — new|saved|applied
 *   keyword    — text search on title + company
 *   location   — text filter on location field
 *   page       — default 1
 *   limit      — default 20
 */
router.get('/', (req, res) => {
  try {
    const {
      portal,
      grade,
      traffic,
      status,
      keyword,
      location,
      page = 1,
      limit = 20,
    } = req.query;

    const conditions = [];
    const params = [];

    if (portal) {
      conditions.push(`portal = ?`);
      params.push(portal);
    }
    if (grade) {
      conditions.push(`grade = ?`);
      params.push(grade);
    }
    if (traffic) {
      conditions.push(`traffic_light = ?`);
      params.push(traffic);
    }
    if (status === 'saved') {
      conditions.push(`is_saved = 1`);
    } else if (status === 'applied') {
      conditions.push(`is_applied = 1`);
    } else if (status === 'new') {
      conditions.push(`is_saved = 0 AND is_applied = 0`);
    } else if (status === 'unapplied') {
      conditions.push(`is_applied = 0`);
    }
    if (keyword) {
      conditions.push(`(title LIKE ? OR company LIKE ?)`);
      params.push(`%${keyword}%`, `%${keyword}%`);
    }
    if (location) {
      conditions.push(`location LIKE ?`);
      params.push(`%${location}%`);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const offset = (parseInt(page) - 1) * parseInt(limit);

    // De-duplicate by (title, company) across all portals.
    // When the same role at the same company appears on multiple portals,
    // keep only the one with the highest match_score.
    const total = db
      .prepare(
        `SELECT COUNT(*) as cnt FROM (
           SELECT 1
           FROM jobs
           ${where}
           GROUP BY LOWER(TRIM(title)), LOWER(TRIM(company))
         ) t`
      )
      .get(...params).cnt;

    const jobs = db
      .prepare(
        `SELECT *
         FROM (
           SELECT id, external_id, title, company, location, portal, url,
                  skills_required, matched_skills, missing_skills,
                  experience_required, salary, posted_date,
                  match_score, grade, traffic_light, is_fresher_role,
                  is_saved, is_applied, fetched_at,
                  MAX(match_score) as _best
           FROM jobs
           ${where}
           GROUP BY LOWER(TRIM(title)), LOWER(TRIM(company))
         )
         ORDER BY match_score DESC, fetched_at DESC
         LIMIT ? OFFSET ?`
      )
      .all(...params, parseInt(limit), offset);

    // Look up queue status for returned jobs
    const queuedIds = new Set();
    if (jobs.length > 0) {
      const placeholders = jobs.map(() => '?').join(',');
      const queued = db.prepare(
        `SELECT DISTINCT job_id FROM bulk_queue WHERE job_id IN (${placeholders}) AND status = 'pending'`
      ).all(...jobs.map(j => j.id));
      for (const q of queued) queuedIds.add(q.job_id);
    }

    const parsed = jobs.map((j) => ({
      ...sanitizeJob(j),
      skills_required: parseArray(j.skills_required),
      matched_skills: parseArray(j.matched_skills),
      missing_skills: parseArray(j.missing_skills),
      in_queue: queuedIds.has(j.id) ? 1 : 0,
    }));

    res.json({
      jobs: parsed,
      total,
      page: parseInt(page),
      totalPages: Math.ceil(total / parseInt(limit)),
    });
  } catch (err) {
    logger.error('GET /api/jobs failed', err);
    res.status(500).json({ error: 'Failed to fetch jobs' });
  }
});

/**
 * GET /api/jobs/:id
 * Returns full job including description.
 */
router.get('/:id', (req, res) => {
  try {
    const job = db.prepare(`SELECT * FROM jobs WHERE id = ?`).get(req.params.id);
    if (!job) return res.status(404).json({ error: 'Job not found' });

    res.json({
      ...sanitizeJob(job),
      skills_required: parseArray(job.skills_required),
      matched_skills: parseArray(job.matched_skills),
      missing_skills: parseArray(job.missing_skills),
    });
  } catch (err) {
    logger.error('GET /api/jobs/:id failed', err);
    res.status(500).json({ error: 'Failed to fetch job' });
  }
});

/**
 * POST /api/jobs/:id/save
 * Saves job to applications with status='Saved'.
 * Also sets is_saved=1 on the jobs row.
 */
router.post('/:id/save', (req, res) => {
  try {
    const job = db.prepare(`SELECT * FROM jobs WHERE id = ?`).get(req.params.id);
    if (!job) return res.status(404).json({ error: 'Job not found' });

    // Check if already saved
    const existing = db
      .prepare(`SELECT id FROM applications WHERE job_id = ?`)
      .get(job.id);

    if (existing) {
      return res.json({ message: 'Already saved', applicationId: existing.id });
    }

    const result = db
      .prepare(
        `INSERT INTO applications (job_id, company, role, portal, url, status)
         VALUES (?, ?, ?, ?, ?, 'Saved')`
      )
      .run(job.id, job.company, job.title, job.portal, job.url);

    db.prepare(`UPDATE jobs SET is_saved = 1 WHERE id = ?`).run(job.id);

    res.json({ message: 'Job saved', applicationId: result.lastInsertRowid });
  } catch (err) {
    logger.error('POST /api/jobs/:id/save failed', err);
    res.status(500).json({ error: 'Failed to save job' });
  }
});

/**
 * POST /api/jobs/:id/queue
 * Adds job to the bulk-apply queue.
 */
router.post('/:id/queue', (req, res) => {
  try {
    const job = db.prepare(`SELECT id, title, company FROM jobs WHERE id = ?`).get(req.params.id);
    if (!job) return res.status(404).json({ error: 'Job not found' });

    const existing = db
      .prepare(`SELECT id FROM bulk_queue WHERE job_id = ? AND status = 'pending'`)
      .get(job.id);
    if (existing) return res.json({ message: 'Already in queue', queueId: existing.id });

    const maxPos = db
      .prepare(`SELECT MAX(position) as mp FROM bulk_queue WHERE status = 'pending'`)
      .get();
    const position = (maxPos.mp || 0) + 1;

    const result = db
      .prepare(`INSERT INTO bulk_queue (job_id, position) VALUES (?, ?)`)
      .run(job.id, position);

    res.json({ message: 'Added to queue', queueId: result.lastInsertRowid, position });
  } catch (err) {
    logger.error('POST /api/jobs/:id/queue failed', err);
    res.status(500).json({ error: 'Failed to add to queue' });
  }
});

/**
 * POST /api/jobs/:id/analyze
 * Runs JD Analyzer on the stored description OR a pasted JD body.
 * Body: { jdText?: string }
 */
router.post('/:id/analyze', (req, res) => {
  try {
    const job = db.prepare(`SELECT * FROM jobs WHERE id = ?`).get(req.params.id);
    if (!job) return res.status(404).json({ error: 'Job not found' });

    const profile = db.prepare(`SELECT * FROM profile WHERE id = 1`).get() || {};
    const jdText = (req.body && req.body.jdText) ? req.body.jdText : (job.description || '');

    if (!jdText) {
      return res.status(400).json({ error: 'No job description available to analyze' });
    }

    const analysis = analyzeJD(jdText, profile);

    // Recommend resume variant based on role
    const variants = parseArray(profile.resume_variants);
    const titleLower = (job.title || '').toLowerCase();
    let recommendedVariant = variants[0] || null;
    for (const v of variants) {
      const vName = (v.name || '').toLowerCase();
      if (titleLower.includes('devops') && vName.includes('devops')) { recommendedVariant = v; break; }
      if (titleLower.includes('backend') && vName.includes('backend')) { recommendedVariant = v; break; }
      if (titleLower.includes('cloud') && vName.includes('cloud')) { recommendedVariant = v; break; }
    }

    res.json({ ...analysis, recommendedVariant });
  } catch (err) {
    logger.error('POST /api/jobs/:id/analyze failed', err);
    res.status(500).json({ error: 'JD analysis failed' });
  }
});

module.exports = router;
