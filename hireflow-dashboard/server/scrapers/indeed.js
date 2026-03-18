/**
 * indeed.js
 * Scrapes fresher jobs from Indeed India (in.indeed.com).
 * Uses Puppeteer — Indeed renders job cards with JS.
 *
 * Selectors derived from user-provided inspect HTML (March 2026).
 */

'use strict';

const puppeteer = require('puppeteer');
const logger = require('../utils/logger');

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const BASE_URL = 'https://in.indeed.com';
const MAX_JOBS_PER_KEYWORD = 25;

function randomDelay(min = 2000, max = 4500) {
  return new Promise((resolve) =>
    setTimeout(resolve, Math.floor(Math.random() * (max - min + 1)) + min)
  );
}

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

async function scrapeKeyword(browser, keyword) {
  const page = await browser.newPage();
  const jobs = [];

  try {
    await page.setUserAgent(USER_AGENT);
    await page.setViewport({ width: 1280, height: 800 });
    await page.setExtraHTTPHeaders({ 'Accept-Language': 'en-IN,en;q=0.9' });

    const url =
      `${BASE_URL}/jobs?q=${encodeURIComponent(keyword)}` +
      `&l=India&fromage=7&sc=0kf%3Aexplvl(ENTRY_LEVEL)%3B`;

    logger.info(`Indeed: navigating to "${keyword}"`);
    await page.goto(url, { waitUntil: 'networkidle2', timeout: 30000 });
    await randomDelay(2000, 4000);

    // Check for CAPTCHA / block
    const blocked = await page.evaluate(() => {
      return document.querySelector('#challenge-running, .g-recaptcha, iframe[src*="captcha"]') !== null;
    });
    if (blocked) {
      logger.error(`Indeed: CAPTCHA detected for "${keyword}", skipping`);
      await page.close().catch(() => {});
      return jobs;
    }

    await page.evaluate(() => window.scrollBy(0, 800));
    await randomDelay(1500, 2500);
    await page.evaluate(() => window.scrollBy(0, 800));
    await randomDelay(1000, 2000);

    const jobCards = await page.evaluate((max, baseUrl) => {
      const results = [];
      const cards = document.querySelectorAll(
        '.job_seen_beacon, .resultContent'
      );

      cards.forEach((card, idx) => {
        if (idx >= max) return;

        const titleEl = card.querySelector(
          'a.jcs-JobTitle, h2.jobTitle a, .jobTitle a'
        );
        const titleSpan = titleEl?.querySelector('span[title]');
        const companyEl = card.querySelector(
          '[data-testid="company-name"], .companyName'
        );
        const locationEl = card.querySelector(
          '[data-testid="text-location"], .companyLocation'
        );
        const salaryEl = card.querySelector(
          '.salary-snippet-container, [data-testid="attribute_snippet_testid"]'
        );
        const snippetEl = card.querySelector(
          '.job-snippet, .heading6'
        );

        const title = titleSpan?.getAttribute('title')
          || titleSpan?.innerText?.trim()
          || titleEl?.innerText?.trim()
          || '';
        const jk = titleEl?.getAttribute('data-jk') || '';
        const href = titleEl?.getAttribute('href') || '';
        const link = href.startsWith('http') ? href : `${baseUrl}${href}`;

        if (!title) return;

        results.push({
          title,
          company: companyEl?.innerText?.trim() || '',
          location: locationEl?.innerText?.trim() || '',
          salary: salaryEl?.innerText?.trim() || '',
          snippet: snippetEl?.innerText?.trim() || '',
          link,
          jk,
        });
      });
      return results;
    }, MAX_JOBS_PER_KEYWORD, BASE_URL);

    for (const card of jobCards) {
      const jobId = card.jk
        || card.link.match(/[?&]jk=([^&]+)/)?.[1]
        || Buffer.from(card.link).toString('base64').slice(0, 20);

      jobs.push({
        external_id: `indeed_${jobId}`,
        title: card.title,
        company: card.company,
        location: card.location,
        portal: 'indeed',
        url: card.link,
        description: card.snippet,
        skills_required: JSON.stringify([]),
        experience_required: 'Entry level',
        salary: card.salary,
        posted_date: '',
        is_fresher_role: 1,
      });
    }

    logger.info(`Indeed: scraped ${jobs.length} jobs for "${keyword}"`);
  } catch (err) {
    logger.error(`Indeed: failed for "${keyword}"`, err.message);
    throw err;
  } finally {
    await page.close().catch(() => {});
  }

  return jobs;
}

async function scrapeJobs(config) {
  let browser;
  const jobs = [];
  let lastErr = null;

  try {
    browser = await launchBrowser();

    for (const keyword of config.keywords) {
      await randomDelay(2500, 5000);
      try {
        const list = await scrapeKeyword(browser, keyword);
        jobs.push(...list);
      } catch (err) {
        lastErr = err;
        logger.error(`Indeed: outer error "${keyword}"`, err.message);
      }
    }
  } catch (err) {
    logger.error('Indeed: browser launch failed', err.message);
    throw err;
  } finally {
    if (browser) await browser.close().catch(() => {});
  }

  if (jobs.length === 0 && lastErr) {
    throw new Error(`Indeed: all keywords failed (${lastErr.message})`);
  }
  return jobs;
}

module.exports = { scrapeJobs };
