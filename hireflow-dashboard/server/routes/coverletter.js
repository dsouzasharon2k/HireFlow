/**
 * routes/coverletter.js
 * Cover note generation endpoint.
 *
 * POST /api/cover/generate
 *   - If user has a Claude API key: calls claude-haiku-4-5
 *   - If no key: returns role-matched fill-in-the-blank template
 */

'use strict';

const express = require('express');
const { z } = require('zod');
const db = require('../database/db');
const logger = require('../utils/logger');
const { parseArray } = require('../services/scorer');
const { validate } = require('../middleware/validate');
const { decryptIfPresent } = require('../utils/secrets');

const router = express.Router();

/** Fill-in-the-blank templates by role type */
const TEMPLATES = {
  devops: `I bring hands-on experience with [YOUR_DEVOPS_SKILLS] that directly maps to your infrastructure automation requirements. At [YOUR_PROJECT/COMPANY], I [SPECIFIC_ACHIEVEMENT_WITH_METRICS]. I'm specifically interested in [COMPANY_NAME] because of your work on [SOMETHING_SPECIFIC_ABOUT_COMPANY].`,

  backend: `My experience with [YOUR_BACKEND_STACK] aligns well with the [ROLE_TITLE] role at [COMPANY_NAME]. During [YOUR_PROJECT], I built [WHAT_YOU_BUILT] that handled [SCALE_OR_IMPACT]. I'd love to bring this same approach to [COMPANY_NAME]'s backend systems.`,

  cloud: `I've worked extensively with [YOUR_CLOUD_SKILLS] and understand the operational demands of cloud support roles. A key example: at [YOUR_PROJECT], I [CLOUD_RELATED_ACHIEVEMENT]. I'm drawn to [COMPANY_NAME] because of [REASON_SPECIFIC_TO_COMPANY].`,

  java: `My Java development experience — including [FRAMEWORKS_YOU_KNOW] — gives me a solid foundation for the [ROLE_TITLE] position. I demonstrated this at [YOUR_PROJECT] where I [JAVA_ACHIEVEMENT]. I'm excited about [COMPANY_NAME]'s [PRODUCT_OR_TECH_AREA].`,

  default: `My background in [YOUR_SKILLS] is a strong fit for the [ROLE_TITLE] position at [COMPANY_NAME]. At [YOUR_PROJECT/COMPANY], I [KEY_ACHIEVEMENT]. I'm particularly interested in [COMPANY_NAME] because [SPECIFIC_REASON].`,
};

/**
 * Picks the best template based on job title.
 * @param {string} title
 * @returns {string}
 */
function pickTemplate(title) {
  const t = (title || '').toLowerCase();
  if (t.includes('devops') || t.includes('sre') || t.includes('site reliability')) return TEMPLATES.devops;
  if (t.includes('backend') || t.includes('node') || t.includes('api')) return TEMPLATES.backend;
  if (t.includes('cloud') || t.includes('aws') || t.includes('azure')) return TEMPLATES.cloud;
  if (t.includes('java') || t.includes('spring')) return TEMPLATES.java;
  return TEMPLATES.default;
}

/**
 * Calls Claude claude-haiku-4-5 to generate a personalised cover note.
 * @param {string} apiKey
 * @param {Object} profile
 * @param {Object} job
 * @param {string[]} topJdKeywords
 * @returns {Promise<string>}
 */
async function generateWithClaude(apiKey, profile, job, topJdKeywords) {
  const Anthropic = require('@anthropic-ai/sdk');
  const client = new Anthropic({ apiKey });

  const profileSkills = parseArray(profile.skills).join(', ');
  const profileName = profile.name || 'the applicant';

  const prompt = `You are writing a concise professional cover note for a job application.

Applicant profile:
- Name: ${profileName}
- Skills: ${profileSkills}
- Experience: ${profile.experience_years || 0} years (fresher)
- City: ${profile.city || 'India'}

Job:
- Title: ${job.title}
- Company: ${job.company}
- Key requirements from JD: ${topJdKeywords.join(', ')}

Write exactly 3 sentences:
1. What the applicant brings that matches this specific role (be concrete, mention 1-2 skills)
2. One concrete example from their background or projects
3. Why this company specifically (use the company name, be genuine)

Tone: confident, direct, no fluff. No greeting, no sign-off. Just the 3 sentences.`;

  const message = await client.messages.create({
    model: 'claude-haiku-4-5',
    max_tokens: 200,
    messages: [{ role: 'user', content: prompt }],
  });

  return message.content[0].text.trim();
}

/**
 * POST /api/cover/generate
 * Body: { jobId, jdText? }
 */
const coverSchema = z.object({
  params: z.object({}).passthrough(),
  query: z.object({}).passthrough(),
  body: z.object({
    jobId: z.union([z.number().int().positive(), z.string().regex(/^\d+$/)]),
    jdText: z.string().max(40000).optional(),
  }),
});

router.post('/generate', validate(coverSchema), async (req, res) => {
  try {
    const { jobId, jdText } = req.body;
    const normalizedJobId = typeof jobId === 'string' ? Number(jobId) : jobId;
    if (!normalizedJobId) return res.status(400).json({ error: 'jobId is required' });

    const job = db.prepare(`SELECT * FROM jobs WHERE id = ?`).get(normalizedJobId);
    if (!job) return res.status(404).json({ error: 'Job not found' });

    const profile = db.prepare(`SELECT * FROM profile WHERE id = 1`).get() || {};
    const apiKey = decryptIfPresent(profile.claude_api_key || '');

    // Extract top keywords from JD text for the prompt
    const text = jdText || job.description || '';
    const jobSkills = parseArray(job.skills_required);
    const topJdKeywords = jobSkills.length > 0 ? jobSkills.slice(0, 5) : ['relevant skills'];

    if (apiKey) {
      try {
        logger.info(`Cover note: using Claude for job ${jobId}`);
        const note = await generateWithClaude(apiKey, profile, job, topJdKeywords);
        return res.json({ note, source: 'claude' });
      } catch (claudeErr) {
        logger.warn('Claude API failed, falling back to template', claudeErr.message);
      }
    }

    // No API key or Claude failed — use template
    const template = pickTemplate(job.title);
    res.json({ note: template, source: 'template' });
  } catch (err) {
    logger.error('POST /api/cover/generate failed', err);
    res.status(500).json({ error: 'Cover note generation failed' });
  }
});

module.exports = router;
