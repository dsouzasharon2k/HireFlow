/**
 * foundit.js
 * Scrapes fresher jobs from Foundit.in (formerly Monster India).
 * Uses Puppeteer because Foundit is a JS-rendered SPA.
 */

'use strict';

const puppeteer = require('puppeteer');
const logger = require('../utils/logger');

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

const MAX_JOBS_PER_KEYWORD = 25;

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

async function scrapeKeyword(browser, keyword) {
  const page = await browser.newPage();
  const jobs = [];

  try {
    await page.setUserAgent(USER_AGENT);
    await page.setViewport({ width: 1280, height: 800 });

    const url =
      `https://www.foundit.in/srp/results?query=${encodeURIComponent(keyword)}` +
      `&experienceRanges=0~2&sort=1&limit=25`;

    logger.info(`Foundit: navigating to "${keyword}"`);
    await page.goto(url, { waitUntil: 'networkidle2', timeout: 30000 });
    await randomDelay(2000, 4000);

    await page.evaluate(() => window.scrollBy(0, 600));
    await randomDelay(1500, 2500);
    await page.evaluate(() => window.scrollBy(0, 600));
    await randomDelay(1000, 2000);

    const jobCards = await page.evaluate((max) => {
      const results = [];
      const cards = document.querySelectorAll(
        '[class*="cardContainer"], [class*="jobCard"], [class*="card-apply-content"], [data-job-id], .srpResultCardContainer'
      );

      cards.forEach((card, idx) => {
        if (idx >= max) return;

        const titleEl = card.querySelector(
          '[class*="jobTitle"], [class*="title"] a, h3 a, a[class*="title"]'
        );
        const companyEl = card.querySelector(
          '[class*="companyName"], [class*="company"]'
        );
        const locationEl = card.querySelector(
          '[class*="location"], [class*="loc"]'
        );
        const expEl = card.querySelector(
          '[class*="experience"], [class*="exp"]'
        );
        const salaryEl = card.querySelector(
          '[class*="salary"], [class*="sal"]'
        );
        const skillEls = card.querySelectorAll(
          '[class*="skillTag"], [class*="skill"] span, [class*="chip"]'
        );

        const title = titleEl?.innerText?.trim() || '';
        const link = titleEl?.closest('a')?.href || titleEl?.href || '';
        if (!title || !link) return;

        const skills = Array.from(skillEls)
          .map(el => el.innerText.trim())
          .filter(s => s && s.length < 40);

        results.push({
          title,
          company: companyEl?.innerText?.trim() || '',
          location: locationEl?.innerText?.trim() || '',
          experience: expEl?.innerText?.trim() || '',
          salary: salaryEl?.innerText?.trim() || '',
          skills,
          link,
          jobId: card.getAttribute('data-job-id') || '',
        });
      });
      return results;
    }, MAX_JOBS_PER_KEYWORD);

    for (const card of jobCards) {
      const jobId = card.jobId ||
        card.link.split('/').filter(Boolean).pop() ||
        Buffer.from(card.link).toString('base64').slice(0, 20);

      jobs.push({
        external_id: `foundit_${jobId}`,
        title: card.title,
        company: card.company,
        location: card.location,
        portal: 'foundit',
        url: card.link,
        description: '',
        skills_required: JSON.stringify(card.skills),
        experience_required: card.experience || '0-2 years',
        salary: card.salary,
        posted_date: '',
        is_fresher_role:
          card.experience.toLowerCase().includes('fresher') ||
          card.experience.includes('0-1')
            ? 1
            : 0,
      });
    }

    logger.info(`Foundit: scraped ${jobs.length} jobs for "${keyword}"`);
  } catch (err) {
    logger.error(`Foundit: failed for "${keyword}"`, err.message);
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
        logger.error(`Foundit: outer error "${keyword}"`, err.message);
      }
    }
  } catch (err) {
    logger.error('Foundit: browser launch failed', err.message);
    throw err;
  } finally {
    if (browser) await browser.close().catch(() => {});
  }

  if (jobs.length === 0 && lastErr) {
    throw new Error(`Foundit: all keywords failed (${lastErr.message})`);
  }
  return jobs;
}

module.exports = { scrapeJobs };
