/**
 * shared/scorer.js
 * Job scoring algorithm — shared between dashboard and extension.
 * Loaded as a plain <script> by content scripts (no ES modules in MV3 content scripts).
 */

/* global window */

(function () {
  'use strict';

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

  function isRecentlyPosted(postedDate, days) {
    if (!postedDate) return false;
    const text = norm(postedDate);
    if (text.includes('today') || text.includes('just') || text.includes('hour')) return true;
    const dayMatch = text.match(/(\d+)\s*day/);
    if (dayMatch && parseInt(dayMatch[1]) <= days) return true;
    const d = new Date(postedDate);
    if (!isNaN(d.getTime())) return Date.now() - d.getTime() < days * 86400000;
    return false;
  }

  /**
   * Scores a job against user profile.
   * @param {Object} job
   * @param {Object} profile
   * @returns {{ score: number, matchedSkills: string[], missingSkills: string[], grade: string, trafficLight: string }}
   */
  function scoreJob(job, profile) {
    const profileSkills = parseArray(profile.skills).map(norm);
    const jobSkills = parseArray(job.skills_required).map(norm);
    const preferredLocations = parseArray(profile.preferred_locations).map(norm);
    const targetRoles = parseArray(profile.target_roles).map(norm);
    const excludeKw = parseArray(profile.exclude_keywords).map(norm);
    const titleLower = norm(job.title);

    if (excludeKw.some((kw) => titleLower.includes(kw))) {
      return { score: 0, matchedSkills: [], missingSkills: jobSkills, grade: 'weak', trafficLight: 'red' };
    }

    const matchedSkills = [];
    const missingSkills = [];
    for (const skill of jobSkills) {
      const matched = profileSkills.some((ps) => ps.includes(skill) || skill.includes(ps));
      if (matched) matchedSkills.push(skill);
      else missingSkills.push(skill);
    }

    let score = profileSkills.length === 0 ? 0 : jobSkills.length === 0 ? 50 : Math.round((matchedSkills.length / jobSkills.length) * 100);

    const expText = norm(job.experience_required || '');
    if (expText.includes('fresher') || expText.includes('0-1')) score += 15;
    else if (expText.includes('0-2') || expText.includes('entry')) score += 10;

    const jobLocation = norm(job.location || '');
    const locationMatch = preferredLocations.length === 0 || jobLocation.includes('remote') || preferredLocations.some((l) => jobLocation.includes(l));
    if (locationMatch) score += 10;

    if (targetRoles.some((r) => titleLower.includes(r))) score += 5;
    if (isRecentlyPosted(job.posted_date, 3)) score += 5;

    score = Math.min(100, score);

    const grade = score >= 80 ? 'strong' : score >= 50 ? 'good' : 'weak';

    const skipAbove = profile.skip_experience_above ?? 2;
    const expYearsMatch = expText.match(/(\d+)\s*[-–]\s*(\d+)/);
    const minExpRequired = expYearsMatch ? parseInt(expYearsMatch[1]) : 0;
    const hardSkip = minExpRequired > skipAbove || !locationMatch;

    const trafficLight = hardSkip ? 'red' : score >= 70 ? 'green' : score >= 40 ? 'yellow' : 'red';

    return { score, matchedSkills, missingSkills, grade, trafficLight };
  }

  // Expose globally for content scripts
  window.HireFlowScorer = { scoreJob, parseArray };
})();
