/**
 * remoteok.js
 * Fetches remote jobs from RemoteOK's free public JSON API.
 * No auth, no Puppeteer, no scraping — just a clean GET request.
 * Returns international remote-friendly jobs.
 */

'use strict';

const axios = require('axios');
const logger = require('../utils/logger');

const API_URL = 'https://remoteok.com/api';

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const TARGET_TAGS = new Set([
  'devops', 'backend', 'java', 'python', 'sre', 'cloud', 'kubernetes',
  'docker', 'linux', 'node', 'golang', 'infrastructure', 'engineer',
  'junior', 'entry', 'developer', 'software', 'ci', 'cd', 'aws',
  'spring', 'jenkins', 'terraform',
]);

function isRelevant(job, keywords) {
  const text = `${job.position || ''} ${(job.tags || []).join(' ')} ${job.company || ''}`.toLowerCase();
  return keywords.some(kw => text.includes(kw.toLowerCase()));
}

async function scrapeJobs(config) {
  const jobs = [];

  try {
    logger.info('RemoteOK: fetching API');
    const resp = await axios.get(API_URL, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json',
      },
      timeout: 15000,
    });

    const data = Array.isArray(resp.data) ? resp.data : [];

    const searchTerms = (config.keywords || []).map(k => k.toLowerCase());
    searchTerms.push('devops', 'backend', 'java', 'python', 'sre', 'cloud', 'junior', 'entry level');

    let count = 0;
    for (const item of data) {
      if (!item.id || !item.position) continue;
      if (count >= 50) break;

      if (!isRelevant(item, searchTerms)) continue;

      const tags = Array.isArray(item.tags) ? item.tags : [];
      const postedDate = item.date ? new Date(item.date).toISOString().slice(0, 10) : '';

      jobs.push({
        external_id: `remoteok_${item.id}`,
        title: item.position,
        company: item.company || 'Unknown',
        location: item.location || 'Remote (Global)',
        portal: 'remoteok',
        url: item.url || `https://remoteok.com/remote-jobs/${item.id}`,
        description: (item.description || '').replace(/<[^>]*>/g, '').slice(0, 500),
        skills_required: JSON.stringify(tags),
        experience_required: /junior|entry|intern|graduate/i.test(item.position) ? 'Entry level' : '',
        salary: item.salary || '',
        posted_date: postedDate,
        is_fresher_role: /junior|entry|intern|graduate|associate/i.test(item.position) ? 1 : 0,
      });
      count++;
    }

    logger.info(`RemoteOK: found ${jobs.length} relevant jobs`);
  } catch (err) {
    logger.error('RemoteOK: failed', err.message);
  }

  return jobs;
}

module.exports = { scrapeJobs };
