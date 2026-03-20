/**
 * routes/profile.js
 * User profile endpoints.
 *
 * GET /api/profile   — fetch profile
 * PUT /api/profile   — update profile
 */

'use strict';

const express = require('express');
const db = require('../database/db');
const logger = require('../utils/logger');
const { scoreJob, parseArray } = require('../services/scorer');
const { encryptIfPresent, decryptIfPresent } = require('../utils/secrets');

const router = express.Router();

/** Fields that store JSON arrays */
const JSON_FIELDS = [
  'skills', 'target_roles', 'preferred_locations',
  'exclude_keywords', 'resume_variants',
];

/**
 * Serialises array/object fields to JSON strings for storage.
 * @param {Object} body
 * @returns {Object}
 */
function serialise(body) {
  const out = { ...body };
  for (const field of JSON_FIELDS) {
    if (field in out) {
      out[field] = Array.isArray(out[field])
        ? JSON.stringify(out[field])
        : out[field]; // already a string
    }
  }
  return out;
}

/**
 * Parses JSON array fields from DB strings to arrays.
 * @param {Object} row
 * @returns {Object}
 */
function deserialise(row) {
  if (!row) return null;
  const out = { ...row };
  for (const field of JSON_FIELDS) {
    try {
      out[field] = JSON.parse(out[field] || '[]');
    } catch (_) {
      out[field] = [];
    }
  }
  const rawKey = decryptIfPresent(out.claude_api_key || '');
  out.has_claude_api_key = rawKey.length > 0 ? 1 : 0;
  out.claude_api_key = '';
  // Security posture flags used by Settings > Security Checklist UI.
  out.security = {
    app_password_enabled: process.env.APP_PASSWORD ? 1 : 0,
    encryption_at_rest_enabled: 1,
  };
  return out;
}

/**
 * GET /api/profile
 */
router.get('/', (req, res) => {
  try {
    const row = db.prepare(`SELECT * FROM profile WHERE id = 1`).get();
    res.json(deserialise(row));
  } catch (err) {
    logger.error('GET /api/profile failed', err);
    res.status(500).json({ error: 'Failed to fetch profile' });
  }
});

/**
 * PUT /api/profile
 * Partial update — only provided fields are updated.
 */
router.put('/', (req, res) => {
  try {
    const body = serialise(req.body);

    if ('claude_api_key' in body) {
      body.claude_api_key = encryptIfPresent(body.claude_api_key || '');
      logger.info('Audit: Claude API key updated in settings');
    }

    const allowedFields = [
      'name', 'email', 'phone', 'city', 'degree', 'graduation_year',
      'skills', 'target_roles', 'preferred_locations',
      'notice_period', 'experience_years', 'is_fresher',
      'resume_variants', 'claude_api_key',
      'skip_experience_above', 'prefer_company_size',
      'exclude_keywords', 'scraper_schedule', 'notifications_enabled',
    ];

    const updates = [];
    const values = [];

    for (const field of allowedFields) {
      if (field in body) {
        updates.push(`${field} = ?`);
        values.push(body[field]);
      }
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'No valid fields to update' });
    }

    updates.push(`updated_at = CURRENT_TIMESTAMP`);
    values.push(1); // WHERE id = 1

    db.prepare(`UPDATE profile SET ${updates.join(', ')} WHERE id = ?`).run(...values);

    const updated = db.prepare(`SELECT * FROM profile WHERE id = 1`).get();
    const profile = deserialise(updated);

    // Re-score all jobs in background so grades match the updated profile
    setImmediate(() => {
      try {
        const jobs = db.prepare(`
          SELECT id, title, company, location, description, skills_required,
                 experience_required, posted_date
          FROM jobs
        `).all();
        const updateStmt = db.prepare(`
          UPDATE jobs SET match_score = ?, matched_skills = ?, missing_skills = ?,
                          grade = ?, traffic_light = ?
          WHERE id = ?
        `);
        for (const row of jobs) {
          const job = {
            ...row,
            skills_required: parseArray(row.skills_required),
          };
          const result = scoreJob(job, profile);
          updateStmt.run(
            result.score,
            JSON.stringify(result.matchedSkills),
            JSON.stringify(result.missingSkills),
            result.grade,
            result.trafficLight,
            row.id
          );
        }
        if (jobs.length > 0) {
          logger.info(`Re-scored ${jobs.length} jobs after profile update`);
        }
      } catch (e) {
        logger.error('Re-score jobs after profile update failed', e);
      }
    });

    res.json(profile);
  } catch (err) {
    logger.error('PUT /api/profile failed', err);
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

module.exports = router;
