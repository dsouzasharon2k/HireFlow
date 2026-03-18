/**
 * glassdoor.js
 * Scrapes fresher jobs from Glassdoor India (glassdoor.co.in).
 * Uses Puppeteer — Glassdoor is JS-rendered.
 *
 * Selectors derived from user-provided inspect HTML (March 2026).
 */

'use strict';

const puppeteer = require('puppeteer');
const logger = require('../utils/logger');

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const BASE_URL = 'https://www.glassdoor.co.in';
const MAX_JOBS_PER_KEYWORD = 20;

function randomDelay(min = 2500, max = 5000) {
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

function buildSearchUrl(keyword) {
  const slug = keyword.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
  return `${BASE_URL}/Job/india-${slug}-jobs-SRCH_IL.0,5_IN115.htm?fromAge=7&seniorityType=entrylevel`;
}

async function scrapeKeyword(browser, keyword) {
  const page = await browser.newPage();
  const jobs = [];

  try {
    await page.setUserAgent(USER_AGENT);
    await page.setViewport({ width: 1280, height: 800 });
    await page.setExtraHTTPHeaders({ 'Accept-Language': 'en-IN,en;q=0.9' });

    const url = buildSearchUrl(keyword);
    logger.info(`Glassdoor: navigating to "${keyword}"`);
    await page.goto(url, { waitUntil: 'networkidle2', timeout: 30000 });
    await randomDelay(2500, 4500);

    // Dismiss login/signup modals if they appear
    await page.evaluate(() => {
      const closeBtn = document.querySelector('[data-test="close-button"], .modal_closeIcon, [aria-label="Close"]');
      if (closeBtn) closeBtn.click();
    });
    await randomDelay(500, 1000);

    await page.evaluate(() => window.scrollBy(0, 800));
    await randomDelay(1500, 2500);
    await page.evaluate(() => window.scrollBy(0, 800));
    await randomDelay(1000, 2000);

    const jobCards = await page.evaluate((max, baseUrl) => {
      const results = [];
      const cards = document.querySelectorAll(
        'li[data-test="jobListing"], [class*="JobsList_jobListItem"]'
      );

      cards.forEach((card, idx) => {
        if (idx >= max) return;

        const titleEl = card.querySelector(
          'a[data-test="job-title"], [class*="JobCard_jobTitle"]'
        );
        const companyEl = card.querySelector(
          '[class*="EmployerProfile_compactEmployerName"], [class*="employerName"]'
        );
        const locationEl = card.querySelector(
          '[data-test="emp-location"], [class*="JobCard_location"]'
        );
        const salaryEl = card.querySelector(
          '[data-test="detailSalary"], [class*="JobCard_salaryEstimate"]'
        );
        const ageEl = card.querySelector(
          '[data-test="job-age"], [class*="JobCard_listingAge"]'
        );

        const title = titleEl?.innerText?.trim() || '';
        const href = titleEl?.getAttribute('href') || '';
        const link = href.startsWith('http') ? href : `${baseUrl}${href}`;
        const jobId = card.getAttribute('data-jobid') || '';

        if (!title) return;

        results.push({
          title,
          company: companyEl?.innerText?.trim() || '',
          location: locationEl?.innerText?.trim() || '',
          salary: salaryEl?.innerText?.trim() || '',
          age: ageEl?.innerText?.trim() || '',
          link,
          jobId,
        });
      });
      return results;
    }, MAX_JOBS_PER_KEYWORD, BASE_URL);

    for (const card of jobCards) {
      const jobId = card.jobId
        || card.link.match(/jl=(\d+)/)?.[1]
        || Buffer.from(card.link).toString('base64').slice(0, 20);

      const isFresher = /intern|fresher|entry|trainee|junior|associate/i.test(card.title);

      jobs.push({
        external_id: `glassdoor_${jobId}`,
        title: card.title,
        company: card.company,
        location: card.location || 'India',
        portal: 'glassdoor',
        url: card.link,
        description: '',
        skills_required: JSON.stringify([]),
        experience_required: isFresher ? 'Entry level' : '',
        salary: card.salary,
        posted_date: card.age,
        is_fresher_role: isFresher ? 1 : 0,
      });
    }

    logger.info(`Glassdoor: scraped ${jobs.length} jobs for "${keyword}"`);
  } catch (err) {
    logger.error(`Glassdoor: failed for "${keyword}"`, err.message);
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
        logger.error(`Glassdoor: outer error "${keyword}"`, err.message);
      }
    }
  } catch (err) {
    logger.error('Glassdoor: browser launch failed', err.message);
    throw err;
  } finally {
    if (browser) await browser.close().catch(() => {});
  }

  if (jobs.length === 0 && lastErr) {
    throw new Error(`Glassdoor: all keywords failed (${lastErr.message})`);
  }
  return jobs;
}

module.exports = { scrapeJobs };
