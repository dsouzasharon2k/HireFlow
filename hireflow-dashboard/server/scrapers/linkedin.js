/**
 * linkedin.js
 * Scrapes LinkedIn public job search (no login required).
 * Uses Puppeteer because LinkedIn renders jobs with JavaScript.
 *
 * Rate limit caution:
 *   - max 20 jobs per keyword per run
 *   - random 2–5 second delay between page actions
 */

'use strict';

const puppeteer = require('puppeteer');
const logger = require('../utils/logger');

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

const MAX_JOBS_PER_KEYWORD = 20;

/**
 * @param {number} min
 * @param {number} max
 * @returns {Promise<void>}
 */
function randomDelay(min = 2000, max = 5000) {
  return new Promise((resolve) =>
    setTimeout(resolve, Math.floor(Math.random() * (max - min + 1)) + min)
  );
}

/**
 * Launches a headless Puppeteer browser (reused across keywords).
 * @returns {Promise<import('puppeteer').Browser>}
 */
async function launchBrowser() {
  return puppeteer.launch({
    headless: 'new',
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-blink-features=AutomationControlled',
      '--window-size=1280,800',
    ],
  });
}

/**
 * Scrapes one keyword from LinkedIn public jobs.
 * @param {import('puppeteer').Browser} browser
 * @param {string} keyword
 * @returns {Promise<Object[]>} normalised job objects
 */
async function scrapeKeyword(browser, keyword) {
  const page = await browser.newPage();
  const jobs = [];

  try {
    await page.setUserAgent(USER_AGENT);
    await page.setViewport({ width: 1280, height: 800 });

    // f_E=1 → Entry level | f_TPR=r604800 → last 7 days
    const url =
      `https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(keyword)}` +
      `&location=India&f_E=1&f_TPR=r604800&position=1&pageNum=0`;

    logger.info(`LinkedIn: navigating to search for "${keyword}"`);
    await page.goto(url, { waitUntil: 'networkidle2', timeout: 30000 });
    await randomDelay(2000, 4000);

    // Scroll to trigger lazy loading
    await page.evaluate(() => window.scrollBy(0, 800));
    await randomDelay(1500, 3000);

    const jobCards = await page.evaluate((max) => {
      const cards = document.querySelectorAll(
        '.jobs-search__results-list li, .base-card, [data-entity-urn]'
      );
      const results = [];

      cards.forEach((card, idx) => {
        if (idx >= max) return;
        const title =
          card.querySelector('.base-search-card__title, h3')?.innerText?.trim() || '';
        const company =
          card.querySelector('.base-search-card__subtitle, h4')?.innerText?.trim() || '';
        const location =
          card.querySelector('.job-search-card__location, .base-search-card__metadata')
            ?.innerText?.trim() || '';
        const link =
          card.querySelector('a.base-card__full-link, a[href*="/jobs/view/"]')?.href || '';
        const posted =
          card.querySelector('time')?.getAttribute('datetime') ||
          card.querySelector('.job-search-card__listdate')?.innerText?.trim() ||
          '';

        if (title && link) {
          results.push({ title, company, location, link, posted });
        }
      });

      return results;
    }, MAX_JOBS_PER_KEYWORD);

    for (const card of jobCards) {
      // Extract job ID from URL
      const idMatch = card.link.match(/\/jobs\/view\/(\d+)/);
      const jobId = idMatch ? idMatch[1] : card.link;

      jobs.push({
        external_id: `linkedin_${jobId}`,
        title: card.title,
        company: card.company,
        location: card.location,
        portal: 'linkedin',
        url: card.link,
        description: '',
        skills_required: JSON.stringify([]),
        experience_required: 'Entry level',
        salary: '',
        posted_date: card.posted,
        is_fresher_role: 1,
      });
    }

    logger.info(`LinkedIn: scraped ${jobs.length} jobs for "${keyword}"`);
  } catch (err) {
    logger.error(`LinkedIn: failed for keyword "${keyword}"`, err.message);
    throw err;
  } finally {
    await page.close().catch(() => {});
  }

  return jobs;
}

/**
 * Main scraper entry point for LinkedIn.
 * @param {import('./index').SearchConfig} config
 * @returns {Promise<Object[]>}
 */
async function scrapeJobs(config) {
  let browser;
  const jobs = [];
  let lastErr = null;

  try {
    browser = await launchBrowser();

    for (const keyword of config.keywords) {
      await randomDelay(2000, 5000);
      try {
        const keywordJobs = await scrapeKeyword(browser, keyword);
        jobs.push(...keywordJobs);
      } catch (err) {
        lastErr = err;
        logger.error(`LinkedIn: outer error for "${keyword}"`, err.message);
      }
    }
  } catch (err) {
    logger.error('LinkedIn: browser launch failed', err.message);
    throw err;
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
  }

  if (jobs.length === 0 && lastErr) {
    throw new Error(`LinkedIn: all keywords failed (${lastErr.message})`);
  }
  return jobs;
}

module.exports = { scrapeJobs };
