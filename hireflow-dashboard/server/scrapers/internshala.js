/**
 * internshala.js
 * Scrapes fresher job listings from Internshala.
 * Uses Axios + Cheerio (HTML is server-rendered).
 * Focuses on: "fresher", "0-1 year", "no experience" listings.
 */

'use strict';

const axios = require('axios');
const cheerio = require('cheerio');
const logger = require('../utils/logger');

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

const BASE_URL = 'https://internshala.com';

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
 * Fetches and parses one Internshala jobs page.
 * @param {string} keyword
 * @returns {Promise<Object[]>}
 */
async function fetchKeywordPage(keyword) {
  const slug = keyword.toLowerCase().replace(/\s+/g, '-');
  const url = `${BASE_URL}/jobs/keyword-${encodeURIComponent(slug)}/`;

  const resp = await axios.get(url, {
    headers: { 'User-Agent': USER_AGENT, Referer: BASE_URL },
    timeout: 15000,
  });

  const $ = cheerio.load(resp.data);
  const jobs = [];

  // Each job card container
  $('.internship_meta, .individual_internship, [id^="internship_meta_"]').each((_, el) => {
    const titleEl = $(el).find('.profile, .job_title, h3 a').first();
    const companyEl = $(el).find('.company_name, .company-name').first();
    const locationEl = $(el).find('.location_link, .location').first();
    const stipendEl = $(el).find('.stipend, .salary').first();
    const expEl = $(el).find('.other_detail_item span').filter((_, s) =>
      $(s).text().toLowerCase().includes('year')
    ).first();
    const linkEl = $(el).find('a.view_detail_button, h3 a, .profile a').first();
    const href = linkEl.attr('href') || '';

    const title = titleEl.text().trim();
    if (!title) return;

    const fullUrl = href.startsWith('http') ? href : `${BASE_URL}${href}`;
    const idPart = href.split('/').filter(Boolean).pop() || Buffer.from(fullUrl).toString('base64').slice(0, 16);

    jobs.push({
      external_id: `internshala_${idPart}`,
      title,
      company: companyEl.text().trim(),
      location: locationEl.text().trim() || 'India',
      portal: 'internshala',
      url: fullUrl,
      description: '',
      skills_required: JSON.stringify([]),
      experience_required: expEl.text().trim() || 'Fresher / 0-1 year',
      salary: stipendEl.text().trim(),
      posted_date: '',
      is_fresher_role: 1,
    });
  });

  return jobs;
}

/**
 * Main scraper entry point for Internshala.
 * @param {import('./index').SearchConfig} config
 * @returns {Promise<Object[]>}
 */
async function scrapeJobs(config) {
  const jobs = [];

  for (const keyword of config.keywords) {
    await randomDelay(1000, 2500);
    try {
      logger.info(`Internshala: fetching jobs for "${keyword}"`);
      const pageJobs = await fetchKeywordPage(keyword);
      jobs.push(...pageJobs);
      logger.info(`Internshala: got ${pageJobs.length} jobs for "${keyword}"`);
    } catch (err) {
      logger.error(`Internshala: failed for "${keyword}"`, err.message);
    }
  }

  return jobs;
}

module.exports = { scrapeJobs };
