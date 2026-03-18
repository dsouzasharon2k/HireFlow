/**
 * cutshort.js
 * Scrapes startup DevOps/backend jobs from Cutshort.io.
 * Uses Axios + Cheerio.
 */

'use strict';

const axios = require('axios');
const cheerio = require('cheerio');
const logger = require('../utils/logger');

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

const BASE_URL = 'https://cutshort.io';

/**
 * @param {number} min
 * @param {number} max
 * @returns {Promise<void>}
 */
function randomDelay(min = 1000, max = 3000) {
  return new Promise((resolve) =>
    setTimeout(resolve, Math.floor(Math.random() * (max - min + 1)) + min)
  );
}

/**
 * Fetches one keyword page from Cutshort.
 * @param {string} keyword
 * @returns {Promise<Object[]>}
 */
async function fetchKeywordPage(keyword) {
  const url = `${BASE_URL}/jobs?q=${encodeURIComponent(keyword)}&minExp=0&maxExp=2`;

  const resp = await axios.get(url, {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'text/html,application/xhtml+xml',
      Referer: BASE_URL,
    },
    timeout: 15000,
  });

  const $ = cheerio.load(resp.data);
  const jobs = [];

  // Cutshort job card selectors
  $('[class*="job-card"], .job-listing, article').each((_, el) => {
    const titleEl = $(el).find('[class*="title"], h2, h3').first();
    const companyEl = $(el).find('[class*="company"], .company-name').first();
    const locationEl = $(el).find('[class*="location"], .location').first();
    const skillsEl = $(el).find('[class*="skill"], .skills, .tags');
    const salaryEl = $(el).find('[class*="salary"], .salary, .ctc').first();
    const linkEl = $(el).find('a').first();
    const href = linkEl.attr('href') || '';

    const title = titleEl.text().trim();
    if (!title) return;

    const skillsList = [];
    skillsEl.find('span, a, li').each((_, s) => {
      const text = $(s).text().trim();
      if (text) skillsList.push(text);
    });

    const idPart =
      href.split('/').filter(Boolean).pop() ||
      Buffer.from(title + companyEl.text()).toString('base64').slice(0, 16);

    const fullUrl = href.startsWith('http') ? href : `${BASE_URL}${href}`;

    jobs.push({
      external_id: `cutshort_${idPart}`,
      title,
      company: companyEl.text().trim(),
      location: locationEl.text().trim() || 'India',
      portal: 'cutshort',
      url: fullUrl,
      description: '',
      skills_required: JSON.stringify(skillsList.slice(0, 10)),
      experience_required: '0-2 years',
      salary: salaryEl.text().trim(),
      posted_date: '',
      is_fresher_role: 0,
    });
  });

  return jobs;
}

/**
 * Main scraper entry point for Cutshort.
 * @param {import('./index').SearchConfig} config
 * @returns {Promise<Object[]>}
 */
async function scrapeJobs(config) {
  const jobs = [];

  for (const keyword of config.keywords) {
    await randomDelay(1000, 2500);
    try {
      logger.info(`Cutshort: fetching jobs for "${keyword}"`);
      const pageJobs = await fetchKeywordPage(keyword);
      jobs.push(...pageJobs);
      logger.info(`Cutshort: got ${pageJobs.length} jobs for "${keyword}"`);
    } catch (err) {
      logger.error(`Cutshort: failed for "${keyword}"`, err.message);
    }
  }

  return jobs;
}

module.exports = { scrapeJobs };
