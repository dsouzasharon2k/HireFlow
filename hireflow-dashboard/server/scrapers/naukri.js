/**
 * naukri.js
 * Scrapes fresher jobs from Naukri.com using Puppeteer.
 * Naukri renders job cards with JavaScript so Axios+Cheerio can't see them.
 * Shares sequential execution with LinkedIn (only one browser at a time).
 */

'use strict';

const puppeteer = require('puppeteer');
const logger = require('../utils/logger');

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

const MAX_JOBS_PER_KEYWORD = 30;

function randomDelay(min = 1500, max = 3500) {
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

/**
 * Scrapes one keyword from Naukri.
 * URL pattern: https://www.naukri.com/{slug}-jobs?k={keyword}&experience=0&nignbevent_src=jobsearchDeskGNB
 */
async function scrapeKeyword(browser, keyword) {
  const page = await browser.newPage();
  const jobs = [];

  try {
    await page.setUserAgent(USER_AGENT);
    await page.setViewport({ width: 1280, height: 800 });

    const slug = keyword.toLowerCase().replace(/\s+/g, '-');
    const url =
      `https://www.naukri.com/${slug}-jobs?k=${encodeURIComponent(keyword)}` +
      `&experience=0&freshness=7`;

    logger.info(`Naukri: navigating to "${keyword}"`);
    await page.goto(url, { waitUntil: 'networkidle2', timeout: 30000 });
    await randomDelay(2000, 4000);

    await page.evaluate(() => window.scrollBy(0, 600));
    await randomDelay(1500, 2500);
    await page.evaluate(() => window.scrollBy(0, 600));
    await randomDelay(1000, 2000);

    const jobCards = await page.evaluate((max) => {
      const results = [];
      const cards = document.querySelectorAll(
        '.cust-job-tuple, .srp-jobtuple-wrapper, [class*="jobTuple"]'
      );
      cards.forEach((card, idx) => {
        if (idx >= max) return;

        const titleEl = card.querySelector('h2 a.title, a.title, [class*="title"] a');
        const companyEl = card.querySelector('a.comp-name, [class*="companyName"]');
        const locationEl = card.querySelector('.locWdth, [class*="location"] span');
        const expEl = card.querySelector('.expwdth, [class*="experience"] span');
        const descEl = card.querySelector('.job-desc');
        const skillEls = card.querySelectorAll('ul.tags-gt li, .tags-gt li');

        const title = titleEl?.innerText?.trim() || '';
        const link = titleEl?.href || '';
        if (!title || !link) return;

        const skills = Array.from(skillEls).map((li) => li.innerText.trim()).filter(Boolean);

        results.push({
          title,
          company: companyEl?.innerText?.trim() || '',
          location: locationEl?.innerText?.trim() || '',
          experience: expEl?.innerText?.trim() || '',
          description: descEl?.innerText?.trim() || '',
          link,
          skills,
        });
      });
      return results;
    }, MAX_JOBS_PER_KEYWORD);

    for (const card of jobCards) {
      const idMatch = card.link.match(/job-listings-(.+?)(?:\?|$)/);
      const jobId = idMatch ? idMatch[1] : Buffer.from(card.link).toString('base64').slice(0, 20);

      jobs.push({
        external_id: `naukri_${jobId}`,
        title: card.title,
        company: card.company,
        location: card.location,
        portal: 'naukri',
        url: card.link,
        description: card.description,
        skills_required: JSON.stringify(card.skills),
        experience_required: card.experience,
        salary: '',
        posted_date: '',
        is_fresher_role:
          card.experience.toLowerCase().includes('fresher') ||
          card.experience.includes('0-1')
            ? 1
            : 0,
      });
    }

    logger.info(`Naukri: scraped ${jobs.length} jobs for "${keyword}"`);
  } catch (err) {
    logger.error(`Naukri: failed for "${keyword}"`, err.message);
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
      await randomDelay(2000, 4000);
      try {
        const list = await scrapeKeyword(browser, keyword);
        jobs.push(...list);
      } catch (err) {
        lastErr = err;
        logger.error(`Naukri: outer error "${keyword}"`, err.message);
      }
    }
  } catch (err) {
    logger.error('Naukri: browser launch failed', err.message);
    throw err;
  } finally {
    if (browser) await browser.close().catch(() => {});
  }

  if (jobs.length === 0 && lastErr) {
    throw new Error(`Naukri: all keywords failed (${lastErr.message})`);
  }
  return jobs;
}

module.exports = { scrapeJobs };
