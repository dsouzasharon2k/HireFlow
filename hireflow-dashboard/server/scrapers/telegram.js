/**
 * telegram.js
 * Scrapes job postings from public Telegram channels via their
 * web preview at t.me/s/{channel} — no auth or bot token needed.
 *
 * Each message is parsed for structured job info:
 *   Company, Role, Location, Experience, CTC, Apply Link
 */

'use strict';

const axios = require('axios');
const cheerio = require('cheerio');
const logger = require('../utils/logger');

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

const CHANNELS = [
  'fresheroffcampus',
  'freshopenings',
  'fresherjobinfo',
  'ProfoundJobs',
];

function randomDelay(min = 1000, max = 2500) {
  return new Promise((resolve) =>
    setTimeout(resolve, Math.floor(Math.random() * (max - min + 1)) + min)
  );
}

function extractField(text, patterns) {
  for (const p of patterns) {
    const match = text.match(p);
    if (match) return match[1].trim();
  }
  return '';
}

/**
 * Parses a single Telegram message into a job object (or null if not a job post).
 */
function parseMessage(text, msgId, channel) {
  if (!text || text.length < 50) return null;

  const hasJobIndicators =
    /hiring|off\s*campus|walk.?in|openings?|vacancy|recruit|apply\s*now/i.test(text);
  const hasRoleIndicator =
    /engineer|developer|analyst|intern|trainee|associate|support|architect|designer|consultant/i.test(text);
  if (!hasJobIndicators && !hasRoleIndicator) return null;

  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);

  let title = '';
  for (const line of lines) {
    const cleaned = line.replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE00}-\u{FEFF}]/gu, '').trim();
    if (cleaned.length > 10 && /hiring|engineer|developer|analyst|intern|trainee|associate/i.test(cleaned)) {
      title = cleaned
        .replace(/off\s*campus\s*\d{4}\s*/i, '')
        .replace(/hiring\s*(freshers?\s*[-–]?\s*)/i, '')
        .replace(/^\s*[-–]\s*/, '')
        .trim();
      if (title.length > 15) break;
    }
  }

  if (!title) {
    const firstLine = lines[0]?.replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE00}-\u{FEFF}]/gu, '').trim();
    if (firstLine && firstLine.length > 10) title = firstLine;
  }
  if (!title || title.length < 5) return null;

  const company = extractField(title, [
    /^(.+?)\s+(?:off\s*campus|hiring|recruit|walk)/i,
    /^(.+?)\s+[-–]/,
  ]);

  const role = extractField(title, [
    /[-–]\s*(.+)$/,
    /hiring\s+(?:freshers?\s*[-–]?\s*)?(.+)/i,
    /for\s+(.+)/i,
  ]) || title;

  const location = extractField(text, [
    /location\s*:\s*(.+)/i,
    /📍\s*(?:location\s*:\s*)?(.+)/i,
    /job\s*location\s*:\s*(.+)/i,
  ]);

  const experience = extractField(text, [
    /experience\s*:\s*(.+)/i,
    /💼\s*(?:experience|work\s*experience)\s*:\s*(.+)/i,
  ]);

  const salary = extractField(text, [
    /ctc\s*:\s*(.+)/i,
    /salary\s*:\s*(.+)/i,
    /💰\s*(?:ctc|salary)\s*:\s*(.+)/i,
  ]);

  const urlMatch = text.match(/apply\s*(?:now|link)?\s*:\s*(https?:\/\/[^\s\)]+)/i)
    || text.match(/(https?:\/\/(?:www\.)?(?!t\.me|telegram|whatsapp|instagram)[^\s\)]+)/i);
  const applyUrl = urlMatch ? urlMatch[1] : `https://t.me/${channel}/${msgId}`;

  const isFresher =
    /fresher|entry\s*level|0[\s-]*[12]\s*year|intern|trainee/i.test(experience) ||
    /fresher|0[\s-]*[12]\s*year/i.test(text);

  return {
    external_id: `telegram_${channel}_${msgId}`,
    title: (company && role !== title) ? `${role} - ${company}` : title,
    company: company || 'Unknown',
    location,
    portal: 'telegram',
    url: applyUrl,
    description: text.slice(0, 500),
    skills_required: JSON.stringify([]),
    experience_required: experience || (isFresher ? 'Fresher' : ''),
    salary,
    posted_date: '',
    is_fresher_role: isFresher ? 1 : 0,
  };
}

/**
 * Scrapes one Telegram channel's public web preview.
 */
async function scrapeChannel(channel) {
  const url = `https://t.me/s/${channel}`;
  const jobs = [];

  try {
    const resp = await axios.get(url, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'text/html',
      },
      timeout: 15000,
    });

    const $ = cheerio.load(resp.data);

    $('.tgme_widget_message_wrap').each((_, el) => {
      const msgEl = $(el).find('.tgme_widget_message');
      const msgId = (msgEl.attr('data-post') || '').split('/').pop();
      const textEl = $(el).find('.tgme_widget_message_text');
      const text = textEl.text();

      const job = parseMessage(text, msgId, channel);
      if (job) jobs.push(job);
    });

    logger.info(`Telegram @${channel}: parsed ${jobs.length} job posts`);
  } catch (err) {
    logger.error(`Telegram @${channel}: failed`, err.message);
  }

  return jobs;
}

/**
 * Main entry point.
 */
async function scrapeJobs(_config) {
  const jobs = [];

  for (const channel of CHANNELS) {
    await randomDelay(1000, 2000);
    try {
      const channelJobs = await scrapeChannel(channel);
      jobs.push(...channelJobs);
    } catch (err) {
      logger.error(`Telegram: outer error for @${channel}`, err.message);
    }
  }

  return jobs;
}

module.exports = { scrapeJobs };
