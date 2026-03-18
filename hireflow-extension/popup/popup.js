/**
 * popup.js
 * HireFlow extension popup — handles all 4 tabs:
 * Find, Profile, Fill, Track.
 */

/* global chrome */

'use strict';

const DASHBOARD_URL = 'http://localhost:3000';

// ── Tab switching ─────────────────────────────────────────────────────────

document.querySelectorAll('.tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
  });
});

// ── Dashboard health check ────────────────────────────────────────────────

async function checkDashboard() {
  const dot = document.getElementById('status-dot');
  try {
    const resp = await fetch(`${DASHBOARD_URL}/api/health`, { signal: AbortSignal.timeout(1500) });
    if (resp.ok) {
      dot.className = 'dot-green';
      dot.title = 'Dashboard running';
      return true;
    }
  } catch (_) {}
  dot.className = 'dot-red';
  dot.title = 'Dashboard not running — start with: npm start';
  return false;
}

// ── FIND TAB ──────────────────────────────────────────────────────────────

async function initFindTab() {
  const portal = await detectCurrentPortal();
  const portalBadge = document.getElementById('find-portal');
  if (portal) {
    portalBadge.textContent = portal.charAt(0).toUpperCase() + portal.slice(1);
    portalBadge.style.display = 'inline-block';
  }

  document.getElementById('btn-rescan').addEventListener('click', async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab) {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['shared/scorer.js', 'content/scanner.js'] });
    }
  });
}

async function detectCurrentPortal() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const url = tab?.url || '';
    if (url.includes('naukri'))      return 'naukri';
    if (url.includes('linkedin'))    return 'linkedin';
    if (url.includes('internshala')) return 'internshala';
    if (url.includes('foundit'))     return 'foundit';
    if (url.includes('cutshort'))    return 'cutshort';
    if (url.includes('indeed.co.in')) return 'indeed';
    if (url.includes('glassdoor'))   return 'glassdoor';
    return '';
  } catch (_) {
    return '';
  }
}

// ── PROFILE TAB ───────────────────────────────────────────────────────────

async function loadProfile() {
  try {
    const result = await chrome.storage.local.get('hireflow_profile');
    const profile = result.hireflow_profile || {};

    document.getElementById('p-name').value      = profile.name || '';
    document.getElementById('p-email').value     = profile.email || '';
    document.getElementById('p-phone').value     = profile.phone || '';
    document.getElementById('p-city').value      = profile.city || '';
    document.getElementById('p-skills').value    = (profile.skills || []).join(', ');
    document.getElementById('p-roles').value     = (profile.target_roles || []).join(', ');
    document.getElementById('p-locations').value = (profile.preferred_locations || []).join(', ');
    document.getElementById('p-notice').value    = profile.notice_period || 'Immediate';
  } catch (err) {
    console.error(err);
  }
}

async function saveProfile() {
  const profile = {
    name:               document.getElementById('p-name').value.trim(),
    email:              document.getElementById('p-email').value.trim(),
    phone:              document.getElementById('p-phone').value.trim(),
    city:               document.getElementById('p-city').value.trim(),
    skills:             document.getElementById('p-skills').value.split(',').map((s) => s.trim()).filter(Boolean),
    target_roles:       document.getElementById('p-roles').value.split(',').map((s) => s.trim()).filter(Boolean),
    preferred_locations:document.getElementById('p-locations').value.split(',').map((s) => s.trim()).filter(Boolean),
    notice_period:      document.getElementById('p-notice').value,
    skip_experience_above: 2,
    exclude_keywords: [],
  };

  await chrome.storage.local.set({ hireflow_profile: profile });

  // Sync to dashboard if running
  try {
    const resp = await fetch(`${DASHBOARD_URL}/api/profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(profile),
      signal: AbortSignal.timeout(2000),
    });
    if (resp.ok) {
      showMsg('profile-msg', '✓ Saved & synced to dashboard', 'success');
      return;
    }
  } catch (_) {}

  showMsg('profile-msg', '✓ Saved locally (dashboard not running)', 'success');
}

async function syncFromDashboard() {
  try {
    const resp = await chrome.runtime.sendMessage({ action: 'SYNC_PROFILE' });
    if (resp.ok) {
      await loadProfile();
      showMsg('profile-msg', '✓ Synced from dashboard', 'success');
    } else {
      showMsg('profile-msg', 'Dashboard not running', 'error');
    }
  } catch (_) {
    showMsg('profile-msg', 'Sync failed', 'error');
  }
}

document.getElementById('btn-save-profile').addEventListener('click', saveProfile);
document.getElementById('btn-sync-profile').addEventListener('click', syncFromDashboard);

// ── FILL TAB ──────────────────────────────────────────────────────────────

async function loadFillFields() {
  try {
    const result = await chrome.storage.local.get('hireflow_fill_extra');
    const extra = result.hireflow_fill_extra || {};
    document.getElementById('f-ctc').value         = extra.current_ctc || '';
    document.getElementById('f-expected-ctc').value= extra.expected_ctc || '';
    document.getElementById('f-tenth').value        = extra.tenth_percent || '';
    document.getElementById('f-twelfth').value      = extra.twelfth_percent || '';
    document.getElementById('f-graduation').value   = extra.graduation_percent || '';
    document.getElementById('f-college').value      = extra.college || '';
    document.getElementById('f-linkedin').value     = extra.linkedin || '';
    document.getElementById('f-github').value       = extra.github || '';
  } catch (_) {}
}

async function autofillForm() {
  // Merge extra fields into profile and save
  const extra = {
    current_ctc:        document.getElementById('f-ctc').value.trim(),
    expected_ctc:       document.getElementById('f-expected-ctc').value.trim(),
    tenth_percent:      document.getElementById('f-tenth').value.trim(),
    twelfth_percent:    document.getElementById('f-twelfth').value.trim(),
    graduation_percent: document.getElementById('f-graduation').value.trim(),
    college:            document.getElementById('f-college').value.trim(),
    linkedin:           document.getElementById('f-linkedin').value.trim(),
    github:             document.getElementById('f-github').value.trim(),
  };

  await chrome.storage.local.set({ hireflow_fill_extra: extra });

  // Merge into profile for autofill content script
  const result = await chrome.storage.local.get('hireflow_profile');
  const profile = { ...(result.hireflow_profile || {}), ...extra };
  await chrome.storage.local.set({ hireflow_profile: profile });

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const response = await chrome.tabs.sendMessage(tab.id, { action: 'AUTOFILL' });
    if (response.success) {
      showMsg('fill-msg', `✓ Filled ${response.filled} fields`, 'success');
    } else {
      showMsg('fill-msg', 'No fillable fields found on this page', 'error');
    }
  } catch (_) {
    showMsg('fill-msg', 'Could not reach the page — try refreshing', 'error');
  }
}

function saveFillFieldsOnly() {
  const extra = {
    current_ctc:        document.getElementById('f-ctc').value.trim(),
    expected_ctc:       document.getElementById('f-expected-ctc').value.trim(),
    tenth_percent:      document.getElementById('f-tenth').value.trim(),
    twelfth_percent:    document.getElementById('f-twelfth').value.trim(),
    graduation_percent: document.getElementById('f-graduation').value.trim(),
    college:            document.getElementById('f-college').value.trim(),
    linkedin:           document.getElementById('f-linkedin').value.trim(),
    github:             document.getElementById('f-github').value.trim(),
  };
  chrome.storage.local.set({ hireflow_fill_extra: extra }).then(() => {
    chrome.storage.local.get('hireflow_profile').then((result) => {
      const profile = { ...(result.hireflow_profile || {}), ...extra };
      chrome.storage.local.set({ hireflow_profile: profile }).then(() => {
        showMsg('fill-msg', '✓ Fill fields saved', 'success');
      });
    });
  });
}

document.getElementById('btn-save-fill').addEventListener('click', saveFillFieldsOnly);
document.getElementById('btn-autofill').addEventListener('click', autofillForm);

// ── TRACK TAB ─────────────────────────────────────────────────────────────

async function loadTracker() {
  const list = document.getElementById('track-list');
  const fuDiv = document.getElementById('track-followups');

  try {
    const apps = await chrome.runtime.sendMessage({ action: 'GET_APPLICATIONS' });

    if (!apps || apps.length === 0) {
      list.innerHTML = '<div class="muted-text">No applications yet. Save jobs from the dashboard to track them here.</div>';
      return;
    }

    // Show last 8 applications
    list.innerHTML = apps.slice(0, 8).map((app) => `
      <div class="track-item">
        <div class="track-item-title">${app.role || app.title || '—'}</div>
        <div class="track-item-meta">${app.company} · ${app.portal || ''}</div>
        <span class="track-item-status status-${app.status || 'Saved'}">${app.status || 'Saved'}</span>
      </div>
    `).join('');

    // Follow-ups
    const followUps = apps.filter((a) => {
      const now = Date.now();
      return a.status === 'Applied' && (
        (a.remind_3d <= now && !a.remind_sent_3d) ||
        (a.remind_7d <= now && !a.remind_sent_7d) ||
        (a.remind_14d <= now && !a.remind_sent_14d)
      );
    });

    if (followUps.length > 0) {
      fuDiv.innerHTML = `
        <div style="color: var(--warning); font-size:12px; font-weight:600; margin-bottom:4px">
          🔔 ${followUps.length} follow-up${followUps.length > 1 ? 's' : ''} needed
        </div>
        ${followUps.slice(0, 3).map((f) => `
          <div style="font-size:11px; color:var(--muted)">${f.company} — ${f.role || ''}</div>
        `).join('')}
      `;
    }
  } catch (err) {
    list.innerHTML = '<div class="muted-text" style="color:var(--danger)">Could not load applications.</div>';
  }
}

// ── Utilities ─────────────────────────────────────────────────────────────

function showMsg(elementId, text, type) {
  const el = document.getElementById(elementId);
  if (!el) return;
  el.textContent = text;
  el.className = `msg ${type}`;
  setTimeout(() => { el.textContent = ''; el.className = 'msg'; }, 3000);
}

// ── Init ──────────────────────────────────────────────────────────────────

(async function init() {
  await Promise.all([
    checkDashboard(),
    loadProfile(),
    loadFillFields(),
    initFindTab(),
    loadTracker(),
  ]);
})();
