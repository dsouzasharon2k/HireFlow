/**
 * routes/applications.js
 * Application tracker endpoints.
 *
 * GET    /api/applications         — list with filters
 * POST   /api/applications         — create manual entry
 * PUT    /api/applications/:id     — update status/notes/dates
 * DELETE /api/applications/:id     — remove entry
 * GET    /api/applications/queue   — bulk apply queue
 * PUT    /api/applications/queue/:id — update queue item status
 * GET    /api/applications/export  — CSV download
 * GET    /api/applications/followups — pending follow-ups
 */

'use strict';

const express = require('express');
const db = require('../database/db');
const logger = require('../utils/logger');
const { parseArray } = require('../services/scorer');

const router = express.Router();

/** Valid application statuses */
const VALID_STATUSES = ['Saved', 'Applied', 'OA', 'Interview', 'Offer', 'Rejected', 'Ghosted'];

/**
 * Computes reminder timestamps when status changes to 'Applied'.
 * @param {string} appliedDate - ISO string or null
 * @returns {{ remind_3d: number, remind_7d: number, remind_14d: number }}
 */
function computeReminders(appliedDate) {
  const base = appliedDate ? new Date(appliedDate).getTime() : Date.now();
  return {
    remind_3d: base + 3 * 24 * 60 * 60 * 1000,
    remind_7d: base + 7 * 24 * 60 * 60 * 1000,
    remind_14d: base + 14 * 24 * 60 * 60 * 1000,
  };
}

/**
 * GET /api/applications
 * Query: status, portal, dateFrom, dateTo
 */
router.get('/', (req, res) => {
  try {
    const { status, portal, dateFrom, dateTo } = req.query;
    const conditions = [];
    const params = [];

    if (status) { conditions.push(`a.status = ?`); params.push(status); }
    if (portal) { conditions.push(`a.portal = ?`); params.push(portal); }
    if (dateFrom) { conditions.push(`a.applied_date >= ?`); params.push(dateFrom); }
    if (dateTo) { conditions.push(`a.applied_date <= ?`); params.push(dateTo); }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const apps = db.prepare(`
      SELECT a.*, j.match_score, j.grade, j.traffic_light, j.skills_required,
             j.matched_skills, j.missing_skills
      FROM applications a
      LEFT JOIN jobs j ON a.job_id = j.id
      ${where}
      ORDER BY a.updated_at DESC
    `).all(...params);

    const parsed = apps.map((a) => ({
      ...a,
      skills_required: parseArray(a.skills_required),
      matched_skills: parseArray(a.matched_skills),
      missing_skills: parseArray(a.missing_skills),
    }));

    res.json(parsed);
  } catch (err) {
    logger.error('GET /api/applications failed', err);
    res.status(500).json({ error: 'Failed to fetch applications' });
  }
});

/**
 * GET /api/applications/followups
 * Returns applications due for follow-up.
 */
router.get('/followups', (req, res) => {
  try {
    const now = Date.now();
    const due = db.prepare(`
      SELECT * FROM applications
      WHERE status = 'Applied'
      AND (
        (remind_3d  <= ? AND remind_sent_3d  = 0) OR
        (remind_7d  <= ? AND remind_sent_7d  = 0) OR
        (remind_14d <= ? AND remind_sent_14d = 0)
      )
    `).all(now, now, now);
    res.json(due);
  } catch (err) {
    logger.error('GET /api/applications/followups failed', err);
    res.status(500).json({ error: 'Failed to fetch follow-ups' });
  }
});

/**
 * GET /api/applications/queue
 * Returns the current bulk-apply queue (pending items).
 */
router.get('/queue', (req, res) => {
  try {
    const queue = db.prepare(`
      SELECT bq.*, j.title, j.company, j.url, j.portal, j.match_score, j.grade
      FROM bulk_queue bq
      JOIN jobs j ON bq.job_id = j.id
      WHERE bq.status = 'pending'
      ORDER BY bq.position ASC
    `).all();
    res.json(queue);
  } catch (err) {
    logger.error('GET /api/applications/queue failed', err);
    res.status(500).json({ error: 'Failed to fetch queue' });
  }
});

/**
 * PUT /api/applications/queue/:id
 * Updates queue item status (done/skipped).
 */
router.put('/queue/:id', (req, res) => {
  try {
    const { status } = req.body;
    if (!['done', 'skipped', 'pending'].includes(status)) {
      return res.status(400).json({ error: 'Invalid queue status' });
    }
    db.prepare(`UPDATE bulk_queue SET status = ? WHERE id = ?`).run(status, req.params.id);
    res.json({ message: 'Queue item updated' });
  } catch (err) {
    logger.error('PUT /api/applications/queue/:id failed', err);
    res.status(500).json({ error: 'Failed to update queue item' });
  }
});

/**
 * DELETE /api/applications/queue
 * Clears all completed/skipped queue items.
 */
router.delete('/queue', (req, res) => {
  try {
    db.prepare(`DELETE FROM bulk_queue WHERE status IN ('done', 'skipped')`).run();
    res.json({ message: 'Queue cleared' });
  } catch (err) {
    logger.error('DELETE /api/applications/queue failed', err);
    res.status(500).json({ error: 'Failed to clear queue' });
  }
});

/**
 * GET /api/applications/export
 * Downloads all applications as CSV.
 */
router.get('/export', (req, res) => {
  try {
    const apps = db.prepare(`
      SELECT a.id, a.company, a.role, a.portal, a.url, a.status,
             a.applied_date, a.interview_date, a.offer_amount,
             a.notes, a.resume_variant, a.created_at
      FROM applications a
      ORDER BY a.created_at DESC
    `).all();

    const headers = [
      'ID','Company','Role','Portal','URL','Status',
      'Applied Date','Interview Date','Offer Amount',
      'Notes','Resume Variant','Created At',
    ];

    const rows = apps.map((a) => [
      a.id, a.company, a.role, a.portal, a.url, a.status,
      a.applied_date || '', a.interview_date || '', a.offer_amount || '',
      (a.notes || '').replace(/"/g, '""'),
      a.resume_variant || '', a.created_at,
    ]);

    const csv = [headers, ...rows]
      .map((row) => row.map((v) => `"${v}"`).join(','))
      .join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="hireflow-applications.csv"');
    res.send(csv);
  } catch (err) {
    logger.error('GET /api/applications/export failed', err);
    res.status(500).json({ error: 'Export failed' });
  }
});

/**
 * POST /api/applications
 * Create a manual application entry.
 * Body: { jobId?, company, role, portal, url, status, notes, resume_variant, cover_note }
 */
router.post('/', (req, res) => {
  try {
    const { jobId, company, role, portal, url, status = 'Saved', notes, resume_variant, cover_note } = req.body;
    if (!company || !role) {
      return res.status(400).json({ error: 'company and role are required' });
    }

    let reminders = {};
    if (status === 'Applied') {
      reminders = computeReminders(req.body.applied_date);
    }

    const result = db.transaction(() => {
      const created = db.prepare(`
        INSERT INTO applications
          (job_id, company, role, portal, url, status, applied_date,
           notes, resume_variant, cover_note,
           remind_3d, remind_7d, remind_14d)
        VALUES
          (@jobId, @company, @role, @portal, @url, @status, @applied_date,
           @notes, @resume_variant, @cover_note,
           @remind_3d, @remind_7d, @remind_14d)
      `).run({
        jobId: jobId || null,
        company, role, portal: portal || '', url: url || '',
        status,
        applied_date: req.body.applied_date || null,
        notes: notes || null,
        resume_variant: resume_variant || null,
        cover_note: cover_note || null,
        remind_3d: reminders.remind_3d || null,
        remind_7d: reminders.remind_7d || null,
        remind_14d: reminders.remind_14d || null,
      });

      if (jobId) {
        db.prepare(`UPDATE jobs SET is_applied = 1, is_saved = 1 WHERE id = ?`).run(jobId);
      }
      return created;
    });

    res.status(201).json({ id: result.lastInsertRowid, message: 'Application created' });
  } catch (err) {
    logger.error('POST /api/applications failed', err);
    res.status(500).json({ error: 'Failed to create application' });
  }
});

/**
 * PUT /api/applications/:id
 * Update status, notes, dates, etc.
 */
router.put('/:id', (req, res) => {
  try {
    const app = db.prepare(`SELECT * FROM applications WHERE id = ?`).get(req.params.id);
    if (!app) return res.status(404).json({ error: 'Application not found' });

    const {
      status, notes, applied_date, interview_date,
      offer_amount, resume_variant, cover_note,
    } = req.body;

    const newStatus = status || app.status;
    let reminders = {
      remind_3d: app.remind_3d,
      remind_7d: app.remind_7d,
      remind_14d: app.remind_14d,
    };

    // Set reminders when status first changes to Applied
    if (newStatus === 'Applied' && app.status !== 'Applied') {
      reminders = computeReminders(applied_date || app.applied_date);
    }

    db.transaction(() => {
      db.prepare(`
        UPDATE applications SET
          status = ?, notes = ?, applied_date = ?, interview_date = ?,
          offer_amount = ?, resume_variant = ?, cover_note = ?,
          remind_3d = ?, remind_7d = ?, remind_14d = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(
        newStatus,
        notes !== undefined ? notes : app.notes,
        applied_date !== undefined ? applied_date : app.applied_date,
        interview_date !== undefined ? interview_date : app.interview_date,
        offer_amount !== undefined ? offer_amount : app.offer_amount,
        resume_variant !== undefined ? resume_variant : app.resume_variant,
        cover_note !== undefined ? cover_note : app.cover_note,
        reminders.remind_3d, reminders.remind_7d, reminders.remind_14d,
        req.params.id
      );

      if (app.job_id && newStatus === 'Applied') {
        db.prepare(`UPDATE jobs SET is_applied = 1 WHERE id = ?`).run(app.job_id);
      }
    });

    res.json({ message: 'Application updated' });
  } catch (err) {
    logger.error('PUT /api/applications/:id failed', err);
    res.status(500).json({ error: 'Failed to update application' });
  }
});

/**
 * DELETE /api/applications/:id
 */
router.delete('/:id', (req, res) => {
  try {
    const app = db.prepare(`SELECT * FROM applications WHERE id = ?`).get(req.params.id);
    if (!app) return res.status(404).json({ error: 'Application not found' });
    db.transaction(() => {
      db.prepare(`DELETE FROM applications WHERE id = ?`).run(req.params.id);
      if (app.job_id) {
        const remaining = db
          .prepare(`SELECT COUNT(*) as cnt FROM applications WHERE job_id = ?`)
          .get(app.job_id);
        if (remaining.cnt === 0) {
          db.prepare(`UPDATE jobs SET is_saved = 0, is_applied = 0 WHERE id = ?`).run(app.job_id);
        }
      }
    });

    res.json({ message: 'Application deleted' });
  } catch (err) {
    logger.error('DELETE /api/applications/:id failed', err);
    res.status(500).json({ error: 'Failed to delete application' });
  }
});

module.exports = router;
