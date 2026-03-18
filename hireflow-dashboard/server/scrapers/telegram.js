/**
 * telegram.js
 * Scrapes job postings from public Telegram channels via their
 * web preview at t.me/s/{channel} — no auth or bot token needed.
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
  'OffCampusJobs4u',
  'latestmncjobs',
  'freshersjobsindia',
];

function randomDelay(min = 1000, max = 2500) {
  return new Promise((resolve) =>
    setTimeout(resolve, Math.floor(Math.random() * (max - min + 1)) + min)
  );
}

/** Strip emoji, URLs, box-drawing chars, leading punctuation from a string. */
function cleanText(str) {
  return str
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[\u2500-\u257F\u2580-\u259F]/g, '') // box drawing
    .replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE00}-\u{FEFF}]/gu, '')
    .replace(/[①②③④⑤⑥⑦⑧⑨⑩1️⃣2️⃣3️⃣4️⃣5️⃣6️⃣7️⃣]/g, '')
    .replace(/^\s*[-–•|*]+\s*/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Extracts the first short, URL-free line that looks like a job role.
 * Returns '' if nothing sensible is found.
 */
function extractTitle(lines) {
  const JOB_RE = /engineer|developer|analyst|intern|trainee|associate|support|architect|designer|consultant|sde|sre|devops|qa|tester|manager|executive/i;

  for (const line of lines) {
    const c = cleanText(line);
    if (!c || c.length < 8 || c.length > 120) continue;
    if (JOB_RE.test(c)) return c;
  }

  // Fallback: first non-empty cleaned line that is short enough
  for (const line of lines) {
    const c = cleanText(line);
    if (c && c.length >= 8 && c.length <= 100 && !/^\d/.test(c)) return c;
  }

  return '';
}

/**
 * Extracts a field using a list of patterns.
 * Always trims the result and caps it at maxLen characters.
 * Also stops at the first newline inside the captured text.
 */
function extractField(text, patterns, maxLen = 120) {
  for (const p of patterns) {
    const match = text.match(p);
    if (match) {
      const raw = match[1].trim();
      // Only take up to the first newline
      const firstLine = raw.split(/\n/)[0].trim();
      const cleaned = cleanText(firstLine);
      if (cleaned) return cleaned.slice(0, maxLen);
    }
  }
  return '';
}

/**
 * Parses a single Telegram message into a job object (or null if not a job post).
 */
function parseMessage(text, msgId, channel) {
  if (!text || text.length < 40) return null;

  // Must have at least one job-related keyword
  const JOB_SIGNAL = /hiring|off.campus|campus.drive|openings?|vacancy|recruit|apply.now|fresher|trainee|intern|engineer|developer|analyst/i;
  if (!JOB_SIGNAL.test(text)) return null;

  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);

  // ── Title ────────────────────────────────────────────────────────────────
  const title = extractTitle(lines);
  if (!title || title.length < 5) return null;

  // ── Company ──────────────────────────────────────────────────────────────
  const company =
    extractField(text, [
      /company\s*:\s*(.+)/i,
      /(?:at|@|by|from)\s+([A-Z][A-Za-z0-9 &.,']{2,40})/,
    ], 80) ||
    // Try pulling company from title "Role – Company"
    (() => {
      const m = title.match(/[-–]\s*(.{3,40})$/);
      return m ? m[1].trim() : '';
    })() ||
    'Unknown';

  // ── Location ─────────────────────────────────────────────────────────────
  // Only grab the first line after a location marker, capped at 100 chars
  const location = extractField(text, [
    /job\s*location\s*:\s*(.+)/i,
    /location\s*:\s*(.+)/i,
    /📍\s*(?:location\s*:\s*)?([^\n|💰🎓🔗]{3,100})/,
  ], 100);

  // ── Experience ───────────────────────────────────────────────────────────
  const experience = extractField(text, [
    /batch\s*:\s*(.+)/i,
    /experience\s*:\s*(.+)/i,
    /exp(?:erience)?\s*[:\-–]\s*(.+)/i,
    /(?:fresher|0[-–\s]*[123]\s*(?:yr|year))/i,
  ], 60) || (
    /fresher|0\s*[-–]\s*[123]\s*(?:yr|year)/i.test(text) ? 'Fresher' : ''
  );

  // ── Salary ───────────────────────────────────────────────────────────────
  const salary = extractField(text, [
    /(?:ctc|salary|stipend|package)\s*:\s*(.+)/i,
    /💰\s*(.{3,60})/,
    /(?:upto?|rs\.?)\s*[\d,.]+\s*(?:lpa|lakh|per\s*month)/i,
  ], 60);

  // ── Apply URL ─────────────────────────────────────────────────────────────
  // Prefer explicit "apply" link, then any non-social short URL
  const applyMatch =
    text.match(/apply(?:\s*(?:now|link|here|at))?\s*[:\-–→]\s*(https?:\/\/\S+)/i) ||
    text.match(/(?:link|url|register)\s*[:\-–→]\s*(https?:\/\/\S+)/i) ||
    text.match(/(https?:\/\/(?!(?:t\.me|telegram|whatsapp|instagram|youtube))\S+)/i);
  const applyUrl = applyMatch ? applyMatch[1].replace(/[)\].,]+$/, '') : `https://t.me/${channel}/${msgId}`;

  const isFresher =
    /fresher|entry.level|0\s*[-–]\s*[123]\s*(?:yr|year)|intern|trainee/i.test(experience + ' ' + text.slice(0, 400));

  return {
    external_id: `telegram_${channel}_${msgId}`,
    title,
    company,
    location,
    portal: 'telegram',
    url: applyUrl,
    description: text.slice(0, 400),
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
      headers: { 'User-Agent': USER_AGENT, Accept: 'text/html' },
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
