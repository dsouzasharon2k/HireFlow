/**
 * scorer.js
 * Scores a job listing against the user's profile.
 *
 * Algorithm (v2 — title + description mining):
 *   1. Skill match: (matched / total) * 60  (from explicit skills OR mined from text)
 *   2. Role title match:  +15
 *   3. Fresher / exp fit: +15 / +10 / +5
 *   4. Location match:    +5
 *   5. Recency:           +5
 *   Capped at 100.
 *
 * When a job lists no skills (common on LinkedIn), the scorer scans
 * the title + description for profile skill keywords instead.
 */

'use strict';

/**
 * @typedef {Object} Profile
 * @property {string[]} skills
 * @property {string[]} target_roles
 * @property {string[]} preferred_locations
 * @property {number}   skip_experience_above
 * @property {string[]} exclude_keywords
 */

/**
 * @typedef {Object} Job
 * @property {string}   title
 * @property {string}   company
 * @property {string}   location
 * @property {string}   description
 * @property {string[]} skills_required
 * @property {string}   experience_required
 * @property {string}   posted_date
 */

/**
 * @typedef {Object} ScoreResult
 * @property {number}   score          - 0–100
 * @property {string[]} matchedSkills
 * @property {string[]} missingSkills
 * @property {string}   grade          - 'strong' | 'good' | 'weak'
 * @property {string}   trafficLight   - 'green' | 'yellow' | 'red' | 'research'
 */

function parseArray(val) {
  if (Array.isArray(val)) return val;
  try {
    const parsed = JSON.parse(val || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

function norm(s) {
  return (s || '').toLowerCase().trim();
}

const SKILL_ALIASES = {
  'ci/cd':        ['jenkins', 'github actions', 'gitlab ci', 'circleci', 'azure devops', 'bamboo', 'argo'],
  'kubernetes':   ['k8s', 'kube'],
  'javascript':   ['js', 'es6', 'ecmascript'],
  'typescript':   ['ts'],
  'node.js':      ['nodejs', 'node'],
  'react':        ['reactjs', 'react.js'],
  'postgresql':   ['postgres', 'pgsql'],
  'mongodb':      ['mongo'],
  'shell scripting': ['bash', 'shell', 'sh'],
  'docker':       ['containerization', 'containers'],
  'aws':          ['amazon web services', 'ec2', 's3', 'lambda', 'cloudformation'],
  'spring boot':  ['springboot', 'spring'],
  'rest apis':    ['restful', 'rest api', 'restful apis', 'rest'],
  'selenium':     ['selenium webdriver'],
  'devops':       ['dev ops', 'dev-ops'],
  'linux':        ['ubuntu', 'centos', 'rhel', 'redhat'],
  'grafana':      ['monitoring dashboard'],
  'prometheus':   ['prom'],
  'git':          ['github', 'gitlab', 'version control'],
  'sql':          ['mysql', 'postgresql', 'postgres', 'rdbms'],
  'microservices':['micro services', 'micro-services'],
  'nginx':        ['nginx ingress'],
  'junit':        ['unit testing', 'unit test'],
  'testng':       ['test automation'],
};

function buildAliasLookup(profileSkills) {
  const lookup = new Map();
  for (const ps of profileSkills) {
    lookup.set(ps, true);
    const aliases = SKILL_ALIASES[ps];
    if (aliases) {
      for (const alias of aliases) {
        lookup.set(norm(alias), true);
      }
    }
  }
  return lookup;
}

function skillMatches(jobSkill, profileSkills, aliasLookup) {
  if (aliasLookup.has(jobSkill)) return true;
  return profileSkills.some(
    (ps) => ps.includes(jobSkill) || jobSkill.includes(ps)
  );
}

function isRecentlyPosted(postedDate, days = 3) {
  if (!postedDate) return false;
  const now = Date.now();
  const cutoff = now - days * 24 * 60 * 60 * 1000;
  const d = new Date(postedDate);
  if (!isNaN(d.getTime())) return d.getTime() > cutoff;
  const text = norm(postedDate);
  if (text.includes('today') || text.includes('just') || text.includes('hour')) return true;
  const dayMatch = text.match(/(\d+)\s*day/);
  if (dayMatch && parseInt(dayMatch[1]) <= days) return true;
  return false;
}

/**
 * Mines skills from free text (title + description) when the job
 * doesn't provide an explicit skills list.
 */
function mineSkillsFromText(text, profileSkills) {
  const found = [];
  const textLower = norm(text);
  const seen = new Set();

  for (const ps of profileSkills) {
    if (seen.has(ps)) continue;
    const escaped = ps.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = ps.length <= 3
      ? new RegExp(`\\b${escaped}\\b`, 'i')
      : new RegExp(escaped, 'i');
    if (pattern.test(textLower)) {
      found.push(ps);
      seen.add(ps);
    }
  }

  for (const [canonical, aliases] of Object.entries(SKILL_ALIASES)) {
    if (seen.has(canonical)) continue;
    for (const alias of aliases) {
      const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const pattern = alias.length <= 3
        ? new RegExp(`\\b${escaped}\\b`, 'i')
        : new RegExp(escaped, 'i');
      if (pattern.test(textLower) && profileSkills.includes(canonical)) {
        found.push(canonical);
        seen.add(canonical);
        break;
      }
    }
  }

  return found;
}

/**
 * Scores a job against the user profile.
 * @param {Job}     job
 * @param {Profile} profile
 * @returns {ScoreResult}
 */
function scoreJob(job, profile) {
  const profileSkills = parseArray(profile.skills).map(norm);
  let jobSkills = parseArray(job.skills_required).map(norm).filter(Boolean);
  const targetRoles = parseArray(profile.target_roles).map(norm);
  const preferredLocations = parseArray(profile.preferred_locations).map(norm);
  const excludeKeywords = parseArray(profile.exclude_keywords).map(norm);

  const titleLower = norm(job.title);

  // ── Exclude-keyword check ───────────────────────────────────────────────
  const hasExcludedKeyword = excludeKeywords.some((kw) => titleLower.includes(kw));
  if (hasExcludedKeyword) {
    return {
      score: 0,
      matchedSkills: [],
      missingSkills: jobSkills,
      grade: 'weak',
      trafficLight: 'red',
    };
  }

  // ── Skill matching ──────────────────────────────────────────────────────
  let skillSource = 'explicit';
  const jobText = `${job.title || ''} ${job.description || ''}`;

  if (jobSkills.length === 0 && profileSkills.length > 0) {
    jobSkills = mineSkillsFromText(jobText, profileSkills);
    skillSource = 'mined';
  }

  const aliasLookup = buildAliasLookup(profileSkills);
  const matchedSkills = [];
  const missingSkills = [];

  for (const skill of jobSkills) {
    if (skillMatches(skill, profileSkills, aliasLookup)) {
      matchedSkills.push(skill);
    } else {
      missingSkills.push(skill);
    }
  }

  let score;
  if (profileSkills.length === 0) {
    score = 25;
  } else if (jobSkills.length === 0) {
    score = 30;
  } else {
    const ratio = matchedSkills.length / jobSkills.length;
    score = Math.round(ratio * 60);
    if (skillSource === 'mined') {
      score = Math.min(score, 50);
    }
  }

  // ── Role title match (important for freshers) ─────────────────────────
  const titleMatch = targetRoles.some((role) => {
    const roleParts = role.split(/\s+/);
    if (roleParts.length >= 2) {
      const keyParts = roleParts.filter(w => w.length > 2);
      return keyParts.every(p => titleLower.includes(p));
    }
    return titleLower.includes(role);
  });
  if (titleMatch) score += 15;

  // ── Experience bonus ────────────────────────────────────────────────────
  const expText = norm(job.experience_required || '');
  if (expText.includes('fresher') || expText.includes('0-1') || expText.includes('0 - 1') || expText.includes('intern')) {
    score += 15;
  } else if (expText.includes('0-2') || expText.includes('0 - 2') || expText.includes('entry') || expText.includes('0-3')) {
    score += 10;
  } else if (expText.includes('1-3') || expText.includes('1 - 3') || expText.includes('1-4')) {
    score += 5;
  }

  // ── Location bonus ──────────────────────────────────────────────────────
  const jobLocation = norm(job.location || '');
  const locationMatch =
    preferredLocations.length === 0 ||
    jobLocation.includes('remote') ||
    jobLocation.includes('work from home') ||
    jobLocation.includes('wfh') ||
    preferredLocations.some((loc) => jobLocation.includes(loc));
  if (locationMatch) score += 5;

  // ── Recency bonus ───────────────────────────────────────────────────────
  if (isRecentlyPosted(job.posted_date, 3)) score += 5;

  score = Math.min(100, Math.max(0, score));

  // ── Grade ───────────────────────────────────────────────────────────────
  let grade;
  if (score >= 70) grade = 'strong';
  else if (score >= 45) grade = 'good';
  else grade = 'weak';

  // ── Traffic light ───────────────────────────────────────────────────────
  const skipAbove = profile.skip_experience_above ?? 3;
  const expYearsMatch = expText.match(/(\d+)\s*[-–]\s*(\d+)/);
  const minExpRequired = expYearsMatch ? parseInt(expYearsMatch[1]) : 0;
  const hardSkip = minExpRequired > skipAbove;

  let trafficLight;
  if (hardSkip) {
    trafficLight = 'red';
  } else if (score >= 70) {
    trafficLight = 'green';
  } else if (score >= 40) {
    trafficLight = 'yellow';
  } else {
    trafficLight = 'red';
  }

  return {
    score,
    matchedSkills: matchedSkills.map((s) => s),
    missingSkills: missingSkills.map((s) => s),
    grade,
    trafficLight,
  };
}

/**
 * Analyses a raw JD text against the user profile.
 * Used by the JD Analyzer feature.
 */
function analyzeJD(jdText, profile) {
  const profileSkills = parseArray(profile.skills).map(norm);
  const jdLower = norm(jdText);

  const frequency = {};
  for (const skill of profileSkills) {
    const regex = new RegExp(`\\b${skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi');
    const matches = jdText.match(regex);
    if (matches) frequency[skill] = matches.length;
  }

  const commonKeywords = [
    'aws', 'azure', 'gcp', 'terraform', 'ansible', 'kubernetes', 'docker',
    'jenkins', 'git', 'python', 'java', 'spring boot', 'node.js', 'react',
    'linux', 'bash', 'ci/cd', 'devops', 'microservices', 'rest api', 'sql',
    'mongodb', 'redis', 'kafka', 'grafana', 'prometheus', 'helm',
  ];

  const missingInJD = [];
  for (const kw of commonKeywords) {
    if (jdLower.includes(kw) && !profileSkills.includes(kw)) {
      const regex = new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi');
      const count = (jdText.match(regex) || []).length;
      missingInJD.push({ skill: kw, count });
    }
  }

  missingInJD.sort((a, b) => b.count - a.count);

  const matchedSkills = profileSkills.filter((s) => jdLower.includes(s));
  const missingSkills = missingInJD.map((m) => `${m.skill} (x${m.count})`);

  const topMatch = Object.entries(frequency).sort((a, b) => b[1] - a[1])[0];
  const suggestion = topMatch
    ? `Move "${topMatch[0]}" higher in your resume — mentioned ${topMatch[1]}x in this JD`
    : 'No specific suggestion — your profile covers the core requirements';

  return { matchedSkills, missingSkills, frequency, suggestion };
}

module.exports = { scoreJob, analyzeJD, parseArray };
