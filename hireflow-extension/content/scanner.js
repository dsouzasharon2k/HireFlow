/**
 * content/scanner.js
 * Scans job listing pages on supported portals.
 * Scores each visible job card against the user's profile.
 * Injects a ranked overlay into the page.
 */

(function () {
  'use strict';
  if (window.__hireflowScanned) return;
  window.__hireflowScanned = true;

  const DASHBOARD_URL = 'http://localhost:3000';

  function detectPortal() {
    const host = window.location.hostname;
    if (host.includes('naukri')) return 'naukri';
    if (host.includes('linkedin')) return 'linkedin';
    if (host.includes('internshala')) return 'internshala';
    if (host.includes('foundit')) return 'foundit';
    if (host.includes('cutshort')) return 'cutshort';
    if (host.includes('indeed.co.in')) return 'indeed';
    if (host.includes('glassdoor')) return 'glassdoor';
    return '';
  }

  function scrapeVisibleJobs(portal) {
    const jobs = [];
    if (portal === 'naukri') {
      document.querySelectorAll('[class*="jobTuple"], .jobTuple, article.jobTuple').forEach((el) => {
        const titleEl = el.querySelector('[class*="title"] a, h2 a');
        const companyEl = el.querySelector('[class*="companyName"], .companyName');
        const locationEl = el.querySelector('[class*="location"]');
        const expEl = el.querySelector('[class*="experience"]');
        const linkEl = el.querySelector('a');
        const title = titleEl ? titleEl.innerText.trim() : '';
        const company = companyEl ? companyEl.innerText.trim() : '';
        const location = locationEl ? locationEl.innerText.trim() : '';
        const exp = expEl ? expEl.innerText.trim() : '';
        const url = linkEl ? linkEl.href : '';
        const skillEls = el.querySelectorAll('[class*="skill"] li, .tags li');
        const skillTags = Array.from(skillEls).map((s) => s.innerText.trim());
        if (title) jobs.push({ title, company, location, experience_required: exp, url, skills_required: skillTags, portal: 'naukri', posted_date: '' });
      });
    }
    if (portal === 'linkedin') {
      document.querySelectorAll('.base-card, .jobs-search__results-list li').forEach((el) => {
        const titleEl = el.querySelector('.base-search-card__title, h3');
        const companyEl = el.querySelector('.base-search-card__subtitle, h4');
        const locationEl = el.querySelector('.job-search-card__location');
        const linkEl = el.querySelector('a');
        const timeEl = el.querySelector('time');
        const title = titleEl ? titleEl.innerText.trim() : '';
        const company = companyEl ? companyEl.innerText.trim() : '';
        const location = locationEl ? locationEl.innerText.trim() : '';
        const url = linkEl ? linkEl.href : '';
        const posted = timeEl ? timeEl.getAttribute('datetime') : '';
        if (title) jobs.push({ title, company, location, experience_required: 'Entry level', url, skills_required: [], portal: 'linkedin', posted_date: posted });
      });
    }
    if (portal === 'internshala') {
      document.querySelectorAll('.internship_meta, .individual_internship').forEach((el) => {
        const titleEl = el.querySelector('.profile, .job_title, h3 a');
        const companyEl = el.querySelector('.company_name');
        const locationEl = el.querySelector('.location_link, .location');
        const linkEl = el.querySelector('a.view_detail_button, h3 a');
        const title = titleEl ? titleEl.innerText.trim() : '';
        const company = companyEl ? companyEl.innerText.trim() : '';
        const location = locationEl ? locationEl.innerText.trim() : '';
        const url = linkEl ? linkEl.href : '';
        if (title) jobs.push({ title, company, location, experience_required: 'Fresher', url, skills_required: [], portal: 'internshala', posted_date: '' });
      });
    }
    if (portal === 'foundit' || portal === 'cutshort') {
      document.querySelectorAll('[class*="jobCard"], [class*="job-card"], .job-listing').forEach((el) => {
        const titleEl = el.querySelector('[class*="title"], h3, h2');
        const companyEl = el.querySelector('[class*="company"], .company-name');
        const linkEl = el.querySelector('a');
        const title = titleEl ? titleEl.innerText.trim() : '';
        const company = companyEl ? companyEl.innerText.trim() : '';
        const url = linkEl ? linkEl.href : '';
        if (title) jobs.push({ title, company, location: '', experience_required: '0-2 years', url, skills_required: [], portal, posted_date: '' });
      });
    }
    if (portal === 'indeed') {
      document.querySelectorAll('.job_seen_beacon, .jobsearch-ResultsList li, [data-jk]').forEach((el) => {
        const titleEl = el.querySelector('.jcs-JobTitle a, h2.jobTitle a');
        const companyEl = el.querySelector('.companyName, [data-testid="company-name"]');
        const locationEl = el.querySelector('.companyLocation, [data-testid="text-location"]');
        const linkEl = titleEl || el.querySelector('a');
        const title = titleEl ? titleEl.innerText.trim() : '';
        const company = companyEl ? companyEl.innerText.trim() : '';
        const location = locationEl ? locationEl.innerText.trim() : '';
        const url = linkEl ? linkEl.href : '';
        if (title && url) jobs.push({ title, company, location, experience_required: '', url, skills_required: [], portal: 'indeed', posted_date: '' });
      });
    }
    if (portal === 'glassdoor') {
      document.querySelectorAll('[data-test="job-card"], .react-job-listing, li.react-job-listing').forEach((el) => {
        const titleEl = el.querySelector('a[data-test="job-link"], .JobCard_jobTitle___7qdO, h2 a');
        const companyEl = el.querySelector('[data-test="employer-name"], .JobCard_employerName__Xemli');
        const locationEl = el.querySelector('[data-test="location"], .JobCard_location__rCz3x');
        const linkEl = titleEl || el.querySelector('a');
        const title = titleEl ? titleEl.innerText.trim() : '';
        const company = companyEl ? companyEl.innerText.trim() : '';
        const location = locationEl ? locationEl.innerText.trim() : '';
        const url = linkEl ? linkEl.href : '';
        if (title && url) jobs.push({ title, company, location, experience_required: '', url, skills_required: [], portal: 'glassdoor', posted_date: '' });
      });
    }
    return jobs;
  }

  const TRAFFIC_EMOJI = { green: '\uD83D\uDFE2', yellow: '\uD83D\uDFE1', red: '\uD83D\uDD34' };

  function renderOverlay(scoredJobs) {
    const existing = document.getElementById('hireflow-overlay');
    if (existing) existing.remove();
    const panel = document.createElement('div');
    panel.id = 'hireflow-overlay';
    const listHtml = scoredJobs.length === 0
      ? '<div class="hf-empty">No job cards detected on this page.</div>'
      : scoredJobs.map((job) =>
          '<div class="hf-job-row" data-url="' + (job.url || '') + '">' +
          '<div class="hf-job-signal">' + (TRAFFIC_EMOJI[job.trafficLight] || '\uD83D\uDD34') + '</div>' +
          '<div class="hf-job-info">' +
          '<div class="hf-job-title">' + (job.title || '').replace(/</g, '&lt;') + '</div>' +
          '<div class="hf-job-company">' + (job.company || '') + ' \u00B7 ' + (job.location || '') + '</div>' +
          '<div class="hf-job-skills">' +
          (job.matchedSkills || []).slice(0, 3).map((s) => '<span class="hf-tag hf-green">' + String(s).replace(/</g, '&lt;') + '</span>').join('') +
          (job.missingSkills || []).slice(0, 2).map((s) => '<span class="hf-tag hf-red">\u2212' + String(s).replace(/</g, '&lt;') + '</span>').join('') +
          '</div></div>' +
          '<div class="hf-job-score hf-' + (job.grade || 'weak') + '">' + (job.score || 0) + '%</div></div>'
        ).join('');
    panel.innerHTML =
      '<div id="hf-header">' +
      '<span id="hf-logo">\u26A1 HireFlow</span>' +
      '<span id="hf-count">' + scoredJobs.length + ' jobs scanned</span>' +
      '<button id="hf-close">\u2715</button></div>' +
      '<div id="hf-list">' + listHtml + '</div>';
    document.body.appendChild(panel);
    document.getElementById('hf-close').addEventListener('click', () => panel.remove());
    panel.querySelectorAll('.hf-job-row[data-url]').forEach((row) => {
      row.addEventListener('click', () => {
        const url = row.getAttribute('data-url');
        if (url) window.open(url, '_blank');
      });
    });
  }

  async function run() {
    const portal = detectPortal();
    if (!portal) return;
    let profile = {};
    try {
      const result = await chrome.storage.local.get('hireflow_profile');
      profile = result.hireflow_profile || {};
    } catch (_) {}
    try {
      const resp = await fetch(DASHBOARD_URL + '/api/profile', { signal: AbortSignal.timeout(2000) });
      if (resp.ok) {
        const dashProfile = await resp.json();
        if (dashProfile) {
          profile = dashProfile;
          await chrome.storage.local.set({ hireflow_profile: dashProfile });
        }
      }
    } catch (_) {}
    if (!profile.skills || !Array.isArray(profile.skills) || profile.skills.length === 0) return;
    const rawJobs = scrapeVisibleJobs(portal);
    if (rawJobs.length === 0) return;
    const scoreJob = window.HireFlowScorer && window.HireFlowScorer.scoreJob;
    if (!scoreJob) return;
    const scoredJobs = rawJobs
      .map((job) => ({ ...job, ...scoreJob(job, profile) }))
      .sort((a, b) => (b.score || 0) - (a.score || 0));
    renderOverlay(scoredJobs);
  }

  setTimeout(run, 1500);
})();
