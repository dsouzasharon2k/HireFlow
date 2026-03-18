/**
 * background/service-worker.js
 * Handles:
 *   - Follow-up reminder alarms (badge count on icon)
 *   - Syncing profile between dashboard and chrome.storage
 *   - Relaying messages between popup and content scripts
 */

/* global chrome, self */

'use strict';

const DASHBOARD_URL = 'http://localhost:3000';

// ── Alarm: check follow-ups every hour ─────────────────────────────────────

chrome.alarms.create('followup-check', { periodInMinutes: 60 });

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === 'followup-check') {
    await checkFollowUps();
  }
});

/**
 * Fetches follow-up reminders from the dashboard and updates badge.
 */
async function checkFollowUps() {
  try {
    const resp = await fetch(`${DASHBOARD_URL}/api/applications/followups`, {
      signal: AbortSignal.timeout(3000),
    });
    if (!resp.ok) return;

    const followUps = await resp.json();
    const count = Array.isArray(followUps) ? followUps.length : 0;

    if (count > 0) {
      chrome.action.setBadgeText({ text: count.toString() });
      chrome.action.setBadgeBackgroundColor({ color: '#f59e0b' });
    } else {
      chrome.action.setBadgeText({ text: '' });
    }
  } catch (_) {
    // Dashboard not running — clear badge
    chrome.action.setBadgeText({ text: '' });
  }
}

// Run immediately on install/update
self.addEventListener('activate', () => checkFollowUps());

// ── Message relay ──────────────────────────────────────────────────────────

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.action === 'SYNC_PROFILE') {
    syncProfileFromDashboard().then(sendResponse).catch(() => sendResponse({ ok: false }));
    return true;
  }

  if (message.action === 'GET_APPLICATIONS') {
    fetchApplications().then(sendResponse).catch(() => sendResponse([]));
    return true;
  }

  if (message.action === 'CHECK_FOLLOWUPS') {
    checkFollowUps().then(() => sendResponse({ ok: true })).catch(() => sendResponse({ ok: false }));
    return true;
  }
});

/**
 * Pulls latest profile from dashboard and saves to chrome.storage.
 */
async function syncProfileFromDashboard() {
  try {
    const resp = await fetch(`${DASHBOARD_URL}/api/profile`, { signal: AbortSignal.timeout(3000) });
    if (!resp.ok) return { ok: false };
    const profile = await resp.json();
    await chrome.storage.local.set({ hireflow_profile: profile });
    return { ok: true, profile };
  } catch (_) {
    return { ok: false };
  }
}

/**
 * Fetches applications from dashboard; falls back to chrome.storage.
 */
async function fetchApplications() {
  try {
    const resp = await fetch(`${DASHBOARD_URL}/api/applications`, { signal: AbortSignal.timeout(3000) });
    if (resp.ok) return await resp.json();
  } catch (_) {}

  // Fallback to locally cached applications
  const result = await chrome.storage.local.get('hireflow_applications');
  return result.hireflow_applications || [];
}
