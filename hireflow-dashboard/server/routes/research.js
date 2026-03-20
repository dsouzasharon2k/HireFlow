/**
 * routes/research.js
 * Company research snapshot endpoint.
 * Fetches publicly available company data once, caches in SQLite.
 *
 * GET /api/research/:company   — get (or fetch) company snapshot
 */

'use strict';

const express = require('express');
const axios = require('axios');
const cheerio = require('cheerio');
const { z } = require('zod');
const db = require('../database/db');
const logger = require('../utils/logger');
const { parseArray } = require('../services/scorer');
const { validate } = require('../middleware/validate');

const router = express.Router();

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

/**
 * Attempts to fetch the public Glassdoor company overview.
 * Glassdoor blocks most scrapers — returns null if it fails.
 * @param {string} companyName
 * @returns {Promise<{rating: number|null, reviews: number|null}>}
 */
async function fetchGlassdoor(companyName) {
  try {
    const query = encodeURIComponent(`${companyName} site:glassdoor.co.in`);
    const resp = await axios.get(`https://www.glassdoor.co.in/Search/results.htm?keyword=${encodeURIComponent(companyName)}`, {
      headers: { 'User-Agent': USER_AGENT },
      timeout: 8000,
    });
    const $ = cheerio.load(resp.data);
    const ratingText = $('[data-test="rating"]').first().text().trim();
    const reviewText = $('[data-test="reviewCount"]').first().text().trim();
    const rating = parseFloat(ratingText) || null;
    const reviews = parseInt(reviewText.replace(/\D/g, '')) || null;
    return { rating, reviews };
  } catch (_) {
    return { rating: null, reviews: null };
  }
}

/**
 * Fetches recent news headlines for a company via Google News RSS.
 * @param {string} companyName
 * @returns {Promise<Array<{title: string, url: string}>>}
 */
async function fetchNews(companyName) {
  try {
    const query = encodeURIComponent(`${companyName} India`);
    const rssUrl = `https://news.google.com/rss/search?q=${query}&hl=en-IN&gl=IN&ceid=IN:en`;
    const resp = await axios.get(rssUrl, {
      headers: { 'User-Agent': USER_AGENT },
      timeout: 8000,
    });
    const $ = cheerio.load(resp.data, { xmlMode: true });
    const items = [];
    $('item').slice(0, 3).each((_, el) => {
      items.push({
        title: $(el).find('title').text().trim(),
        url: $(el).find('link').text().trim() || $(el).find('guid').text().trim(),
      });
    });
    return items;
  } catch (_) {
    return [];
  }
}

/**
 * GET /api/research/:company
 * Returns cached snapshot or fetches fresh data.
 */
const researchSchema = z.object({
  body: z.object({}).passthrough(),
  query: z.object({}).passthrough(),
  params: z.object({
    company: z.string().min(1).max(120),
  }),
});

router.get('/:company', validate(researchSchema), async (req, res) => {
  const companyName = decodeURIComponent(req.params.company);

  try {
    // Return from cache if available
    const cached = db
      .prepare(`SELECT * FROM company_cache WHERE company_name = ?`)
      .get(companyName);

    if (cached) {
      return res.json({
        ...cached,
        tech_stack: parseArray(cached.tech_stack),
        recent_news: parseArray(cached.recent_news),
        cached: true,
      });
    }

    logger.info(`Researching company: ${companyName}`);

    // Fetch in parallel (best effort — failures return null)
    const [glassdoor, news] = await Promise.all([
      fetchGlassdoor(companyName),
      fetchNews(companyName),
    ]);

    // Gather tech stack from existing job listings for this company
    const techJobs = db.prepare(
      `SELECT skills_required FROM jobs WHERE company LIKE ? LIMIT 20`
    ).all(`%${companyName}%`);

    const techSet = new Set();
    for (const j of techJobs) {
      for (const s of parseArray(j.skills_required)) {
        techSet.add(s.toLowerCase().trim());
      }
    }
    const techStack = [...techSet].slice(0, 10);

    const snapshot = {
      company_name: companyName,
      glassdoor_rating: glassdoor.rating,
      glassdoor_reviews: glassdoor.reviews,
      tech_stack: JSON.stringify(techStack),
      recent_news: JSON.stringify(news),
    };

    db.prepare(`
      INSERT OR REPLACE INTO company_cache
        (company_name, glassdoor_rating, glassdoor_reviews, tech_stack, recent_news)
      VALUES
        (@company_name, @glassdoor_rating, @glassdoor_reviews, @tech_stack, @recent_news)
    `).run(snapshot);

    res.json({
      ...snapshot,
      tech_stack: techStack,
      recent_news: news,
      cached: false,
    });
  } catch (err) {
    logger.error(`GET /api/research/${companyName} failed`, err);
    res.status(500).json({ error: 'Research failed' });
  }
});

module.exports = router;
