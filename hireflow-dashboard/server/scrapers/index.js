/**
 * scrapers/index.js
 * Orchestrator — runs all portal scrapers sequentially,
 * deduplicates results, scores each job, and inserts into the database.
 *
 * Scrapers run one-by-one to avoid rate limiting.
 * A single failing scraper never stops the rest.
 */

'use strict';

const db = require('../database/db');
const logger = require('../utils/logger');
const { scoreJob, parseArray } = require('../services/scorer');

const naukri = require('./naukri');
const linkedin = require('./linkedin');
const internshala = require('./internshala');
const foundit = require('./foundit');
const telegram = require('./telegram');
const indeed = require('./indeed');
const glassdoor = require('./glassdoor');
const remoteok = require('./remoteok');
// Disabled: cutshort (requires login to see listings).
// const cutshort = require('./cutshort');

/**
 * @typedef {Object} SearchConfig
 * @property {string[]} keywords
 * @property {string}   location        - comma-separated
 * @property {string}   experience      - '0-2'
 * @property {boolean}  fresherOnly
 */

/** Default search config. Overridden by user's profile settings at runtime. */
const DEFAULT_CONFIG = {
  keywords: [
    'DevOps Engineer',
    'Backend Developer',
    'Cloud Support Engineer',
    'Java Developer',
    'Associate Software Engineer',
    'Python Developer',
    'Site Reliability Engineer',
  ],
  location: 'Pune,Bangalore,Mumbai,Hyderabad,Chennai,Remote',
  experience: '0-2',
  fresherOnly: true,
};

/**
 * Active portals. Scrapers run sequentially (one at a time).
 * Puppeteer-based: Naukri, LinkedIn, Foundit, Indeed, Glassdoor.
 * Lightweight HTTP: Internshala (API), Telegram (public channel web preview).
 * Disabled: cutshort (login-wall).
 */
const PORTALS = [
  { name: 'telegram', module: telegram },
  { name: 'internshala', module: internshala },
  { name: 'naukri', module: naukri },
  { name: 'linkedin', module: linkedin },
  { name: 'foundit', module: foundit },
  { name: 'indeed', module: indeed },
  { name: 'glassdoor', module: glassdoor },
  { name: 'remoteok', module: remoteok },
];

const AUTO_SKIP_WINDOW = 3;

/**
 * If a portal has repeatedly returned zero jobs or errors in recent runs,
 * skip it temporarily to keep the overall fetch cycle faster and healthier.
 */
function shouldAutoSkipPortal(portalName) {
  try {
    const recent = db.prepare(`
      SELECT status, jobs_found
      FROM fetch_log
      WHERE portal = ?
      ORDER BY id DESC
      LIMIT ?
    `).all(portalName, AUTO_SKIP_WINDOW);

    if (recent.length < AUTO_SKIP_WINDOW) return false;
    const consistentlyBad = recent.every((r) => r.status === 'error' || Number(r.jobs_found || 0) === 0);
    return consistentlyBad;
  } catch (_) {
    return false;
  }
}

/**
 * Reads the user profile to build a dynamic search config.
 * Falls back to DEFAULT_CONFIG if profile is not set.
 * @returns {SearchConfig}
 */
function buildSearchConfig() {
  try {
    const profile = db.prepare(`SELECT * FROM profile WHERE id = 1`).get();
    if (!profile) return DEFAULT_CONFIG;

    const targetRoles = parseArray(profile.target_roles);
    const locations = parseArray(profile.preferred_locations);
    const excludeKw = parseArray(profile.exclude_keywords);

    return {
      keywords: targetRoles.length > 0 ? targetRoles : DEFAULT_CONFIG.keywords,
      location:
        locations.length > 0
          ? locations.join(',')
          : DEFAULT_CONFIG.location,
      experience: '0-2',
      fresherOnly: profile.is_fresher === 1,
      excludeKeywords: excludeKw,
    };
  } catch (err) {
    logger.error('Could not read profile for search config', err);
    return DEFAULT_CONFIG;
  }
}

/**
 * Fetches the user profile for scoring.
 * @returns {Object}
 */
function getProfile() {
  try {
    return db.prepare(`SELECT * FROM profile WHERE id = 1`).get() || {};
  } catch (_) {
    return {};
  }
}

/**
 * Inserts a single job into the database.
 * Skips if external_id already exists (deduplication).
 * Scores the job before inserting.
 *
 * @param {Object}  job
 * @param {Object}  profile - for scoring
 * @returns {{ inserted: boolean }}
 */
function upsertJob(job, profile) {
  try {
    const existing = db
      .prepare(`SELECT id FROM jobs WHERE external_id = ?`)
      .get(job.external_id);

    if (existing) return { inserted: false };

    const result = scoreJob(job, profile);
    const companyTitleKey = `${String(job.company || '').trim().toLowerCase()}::${String(job.title || '').trim().toLowerCase()}`;

    db.prepare(`
      INSERT INTO jobs (
        external_id, title, company, location, portal, url,
        description, skills_required, experience_required,
        salary, posted_date, match_score, matched_skills,
        missing_skills, grade, traffic_light, is_fresher_role, company_title_key
      ) VALUES (
        @external_id, @title, @company, @location, @portal, @url,
        @description, @skills_required, @experience_required,
        @salary, @posted_date, @match_score, @matched_skills,
        @missing_skills, @grade, @traffic_light, @is_fresher_role, @company_title_key
      )
    `).run({
      ...job,
      match_score: result.score,
      matched_skills: JSON.stringify(result.matchedSkills),
      missing_skills: JSON.stringify(result.missingSkills),
      grade: result.grade,
      traffic_light: result.trafficLight,
      company_title_key: companyTitleKey,
    });

    return { inserted: true };
  } catch (err) {
    logger.error(`Failed to insert job: ${job.title} @ ${job.company}`, err.message);
    return { inserted: false };
  }
}

/**
 * Runs all portal scrapers sequentially and saves results.
 * Called by the scheduler and POST /api/fetch/now.
 *
 * @returns {Promise<Object[]>} array of per-portal log entries
 */
async function runAllScrapers() {
  const config = buildSearchConfig();
  const profile = getProfile();
  const runResults = [];

  logger.info(`Starting full scrape — ${PORTALS.length} portals, ${config.keywords.length} keywords`);

  for (const { name, module: scraperModule } of PORTALS) {
    const startTime = Date.now();
    let jobsFound = 0;
    let jobsNew = 0;
    let status = 'success';
    let errorMessage = null;

    try {
      if (shouldAutoSkipPortal(name)) {
        status = 'skipped';
        errorMessage = `Auto-skipped: last ${AUTO_SKIP_WINDOW} runs returned zero jobs or errors`;
        logger.warn(`${name}: ${errorMessage}`);
      } else {
      logger.info(`Running scraper: ${name}`);
      const rawJobs = await scraperModule.scrapeJobs(config);
      jobsFound = rawJobs.length;

      for (const job of rawJobs) {
        const { inserted } = upsertJob(job, profile);
        if (inserted) jobsNew++;
      }

      logger.info(`${name}: ${jobsFound} found, ${jobsNew} new (${Date.now() - startTime}ms)`);
      }
    } catch (err) {
      status = 'error';
      errorMessage = err.message;
      logger.error(`${name}: scraper threw unexpectedly`, err);
    }

    // Log this portal's run to fetch_log
    try {
      db.prepare(`
        INSERT INTO fetch_log (portal, jobs_found, jobs_new, status, error_message)
        VALUES (?, ?, ?, ?, ?)
      `).run(name, jobsFound, jobsNew, status, errorMessage);
    } catch (logErr) {
      logger.error('Failed to write fetch_log', logErr);
    }

    runResults.push({ portal: name, jobsFound, jobsNew, status, errorMessage });
  }

  logger.info('Full scrape complete', runResults);
  return runResults;
}

module.exports = { runAllScrapers, buildSearchConfig };
