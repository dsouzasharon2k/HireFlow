/**
 * scheduler.js
 * Manages all recurring background tasks:
 *   - Scrape all portals every 6 hours (configurable)
 *   - Send daily digest at 9 AM via node-notifier
 *   - Check follow-up reminders every hour
 */

'use strict';

const cron = require('node-cron');
const notifier = require('node-notifier');
const path = require('path');
const db = require('../database/db');
const logger = require('../utils/logger');
const { runAllScrapers } = require('../scrapers/index');

/** Tracks whether a fetch is currently running (prevents overlap). */
let fetchInProgress = false;

/**
 * Triggers a full scrape of all portals.
 * Called by cron and POST /api/fetch/now.
 * @returns {Promise<void>}
 */
async function triggerFetch() {
  if (fetchInProgress) {
    logger.warn('Fetch already in progress — skipping duplicate trigger');
    return;
  }
  fetchInProgress = true;
  logger.info('Scheduler: starting job fetch from all portals');
  try {
    await runAllScrapers();
    logger.info('Scheduler: job fetch completed');
  } catch (err) {
    logger.error('Scheduler: job fetch failed', err);
  } finally {
    fetchInProgress = false;
  }
}

/**
 * Builds and sends the daily morning digest.
 * Stores result in digest_log table.
 */
async function sendDailyDigest() {
  logger.info('Scheduler: building daily digest');
  try {
    const today = new Date().toISOString().slice(0, 10);

    // Count jobs fetched today
    const newJobs = db
      .prepare(`SELECT COUNT(*) as cnt FROM jobs WHERE date(fetched_at) = ?`)
      .get(today);

    const strongMatches = db
      .prepare(
        `SELECT COUNT(*) as cnt FROM jobs WHERE grade = 'strong' AND date(fetched_at) = ?`
      )
      .get(today);

    const pendingFollowUps = db
      .prepare(
        `SELECT COUNT(*) as cnt FROM applications
         WHERE status = 'Applied'
         AND (
           (remind_3d  <= ? AND remind_sent_3d  = 0) OR
           (remind_7d  <= ? AND remind_sent_7d  = 0) OR
           (remind_14d <= ? AND remind_sent_14d = 0)
         )`
      )
      .get(Date.now(), Date.now(), Date.now());

    const topJobs = db
      .prepare(
        `SELECT title, company, match_score FROM jobs
         WHERE grade = 'strong'
         ORDER BY match_score DESC LIMIT 3`
      )
      .all();

    const summary = {
      date: today,
      newJobs: newJobs.cnt,
      strongMatches: strongMatches.cnt,
      pendingFollowUps: pendingFollowUps.cnt,
      topJobs,
    };

    // Persist digest
    db.prepare(
      `INSERT OR REPLACE INTO digest_log (date, new_jobs, strong_matches, summary_json)
       VALUES (?, ?, ?, ?)`
    ).run(today, summary.newJobs, summary.strongMatches, JSON.stringify(summary));

    // Desktop notification
    const topLine =
      topJobs.length > 0
        ? `Top pick: ${topJobs[0].title} @ ${topJobs[0].company}`
        : 'Open dashboard to review new jobs';

    notifier.notify({
      title: `HireFlow — ${summary.strongMatches} strong matches today`,
      message: `${summary.newJobs} new jobs found.\n${topLine}`,
      icon: path.join(__dirname, '../../client/public/logo.png'),
      wait: false,
    });

    logger.info('Scheduler: daily digest sent', summary);
  } catch (err) {
    logger.error('Scheduler: daily digest failed', err);
  }
}

/**
 * Checks applications in 'Applied' status and fires reminder
 * notifications for those past their 3d / 7d / 14d thresholds.
 */
async function checkFollowUpReminders() {
  try {
    const now = Date.now();

    const due = db
      .prepare(
        `SELECT id, company, role,
           remind_3d, remind_7d, remind_14d,
           remind_sent_3d, remind_sent_7d, remind_sent_14d
         FROM applications
         WHERE status = 'Applied'
         AND (
           (remind_3d  <= ? AND remind_sent_3d  = 0) OR
           (remind_7d  <= ? AND remind_sent_7d  = 0) OR
           (remind_14d <= ? AND remind_sent_14d = 0)
         )`
      )
      .all(now, now, now);

    for (const app of due) {
      let dayLabel = '';
      let updateField = '';

      if (app.remind_3d <= now && !app.remind_sent_3d) {
        dayLabel = '3 days';
        updateField = 'remind_sent_3d';
      } else if (app.remind_7d <= now && !app.remind_sent_7d) {
        dayLabel = '7 days';
        updateField = 'remind_sent_7d';
      } else if (app.remind_14d <= now && !app.remind_sent_14d) {
        dayLabel = '14 days';
        updateField = 'remind_sent_14d';
      }

      if (!updateField) continue;

      notifier.notify({
        title: `HireFlow Follow-up: ${app.company}`,
        message: `No response from ${app.company} (${app.role}) in ${dayLabel}. Consider following up.`,
        wait: false,
      });

      db.prepare(
        `UPDATE applications SET ${updateField} = 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?`
      ).run(app.id);

      logger.info(`Reminder sent: ${app.company} — ${app.role} (${dayLabel})`);
    }
  } catch (err) {
    logger.error('Scheduler: follow-up reminder check failed', err);
  }
}

/**
 * Reads the user's scraper_schedule setting and returns a cron expression.
 * @returns {string} cron expression
 */
function getScraperCron() {
  try {
    const profile = db.prepare(`SELECT scraper_schedule FROM profile WHERE id = 1`).get();
    const schedule = (profile && profile.scraper_schedule) || '6h';
    if (schedule === '12h') return '0 */12 * * *';
    if (schedule === 'manual') return null; // don't schedule
    return '0 */6 * * *'; // default 6h
  } catch (_) {
    return '0 */6 * * *';
  }
}

/**
 * Sends a desktop notification reminding the user to check sites
 * that can't be auto-scraped. Skips sleep hours (12am-6am IST).
 */
function sendManualCheckReminder() {
  const now = new Date();
  const istHour = (now.getUTCHours() + 5) % 24 + (now.getUTCMinutes() >= 30 ? 1 : 0);
  if (istHour >= 0 && istHour < 6) {
    logger.info('Scheduler: skipping manual reminder (sleep hours)');
    return;
  }

  const MANUAL_SITES = {
    'Tier 1 (daily)': ['Naukri alerts', 'LinkedIn Easy Apply'],
    'Tier 2 (2-3 days)': ['Hirist', 'Unstop', 'Wellfound'],
    'Weekly': ['Relocate.me', 'We Work Remotely'],
    'Freelancing': ['Upwork (send 2-3 proposals)'],
  };

  const dayOfWeek = now.getDay();
  let tasks = [...MANUAL_SITES['Tier 1 (daily)']];

  if (dayOfWeek % 2 === 0) {
    tasks.push(...MANUAL_SITES['Tier 2 (2-3 days)']);
  }
  if (dayOfWeek === 1 || dayOfWeek === 5) {
    tasks.push(...MANUAL_SITES['Weekly']);
  }
  tasks.push(...MANUAL_SITES['Freelancing']);

  const message = tasks.map((t, i) => `${i + 1}. ${t}`).join('\n');

  notifier.notify({
    title: 'HireFlow — Time to check job sites',
    message: `Manual check:\n${message}`,
    icon: path.join(__dirname, '../../client/public/logo.png'),
    wait: false,
  });

  logger.info('Scheduler: manual check reminder sent', { tasks });
}

/** Active cron task handles — stored so we can stop them if needed. */
const tasks = [];

/**
 * Starts all cron tasks.
 * Called once from server/index.js after Express is ready.
 */
function startScheduler() {
  const scraperCron = getScraperCron();

  if (scraperCron) {
    const scraperTask = cron.schedule(scraperCron, () => {
      triggerFetch().catch(() => {});
    });
    tasks.push(scraperTask);
    logger.info(`Scheduler: job scraper cron started (${scraperCron})`);
  } else {
    logger.info('Scheduler: scraper set to manual-only');
  }

  // Daily digest at 9:00 AM
  const digestTask = cron.schedule('0 9 * * *', () => {
    sendDailyDigest().catch(() => {});
  });
  tasks.push(digestTask);
  logger.info('Scheduler: daily digest cron started (09:00 daily)');

  // Follow-up reminder check every hour
  const reminderTask = cron.schedule('0 * * * *', () => {
    checkFollowUpReminders().catch(() => {});
  });
  tasks.push(reminderTask);
  logger.info('Scheduler: follow-up reminder cron started (every hour)');

  // Manual site check reminder every 6 hours (skip sleep 12am-6am IST)
  const manualReminderTask = cron.schedule('0 */6 * * *', () => {
    sendManualCheckReminder();
  });
  tasks.push(manualReminderTask);
  logger.info('Scheduler: manual check reminder started (every 6h, skip sleep)');
}

/** Stops all cron tasks (used during tests or graceful shutdown). */
function stopScheduler() {
  tasks.forEach((t) => t.stop());
  tasks.length = 0;
}

function getFetchInProgress() {
  return fetchInProgress;
}

module.exports = { startScheduler, stopScheduler, triggerFetch, getFetchInProgress };
