/**
 * api.js
 * Centralised API helper — all fetch calls go through here.
 * In dev (Vite on :5173), hit Express on :3000 directly so the app works even if proxy fails.
 * In prod, use relative /api (same origin as Express).
 */

const isDev = typeof window !== 'undefined' && window.location.port === '5173';
const BASE = isDev ? 'http://localhost:3000/api' : '/api';

export class ApiError extends Error {
  constructor(message, status = 0, code = 'UNKNOWN') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.retryable = status >= 500 || status === 0;
  }
}

function serializeParams(params = {}) {
  const normalized = {};
  for (const [key, value] of Object.entries(params)) {
    if (value == null || value === '') continue;
    if (Array.isArray(value)) {
      if (value.length > 0) normalized[key] = value.join(',');
    } else {
      normalized[key] = value;
    }
  }
  return new URLSearchParams(normalized).toString();
}

function getAuthHeaders() {
  if (typeof window === 'undefined') return {};
  const appPassword = window.localStorage.getItem('hireflow_app_password') || '';
  return appPassword ? { 'x-app-password': appPassword } : {};
}

/**
 * @param {string} path
 * @param {RequestInit} [options]
 * @returns {Promise<any>}
 */
async function request(path, options = {}) {
  const url = path.startsWith('/') ? `${BASE}${path}` : `${BASE}/${path}`;
  try {
    const res = await fetch(url, {
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders(), ...options.headers },
      ...options,
    });
    const text = await res.text();
    if (!res.ok) {
      let parsed = null;
      try {
        parsed = text ? JSON.parse(text) : null;
      } catch (_) {
        parsed = null;
      }
      throw new ApiError(
        parsed?.error || res.statusText || `Request failed: ${res.status}`,
        res.status,
        parsed?.code || 'HTTP_ERROR'
      );
    }
    return text ? JSON.parse(text) : null;
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    if (err instanceof ApiError) throw err;
    throw new ApiError(err?.message || 'Network error', 0, 'NETWORK_ERROR');
  }
}

// ── Jobs ──────────────────────────────────────────────────────────────────
export const api = {
  dashboard: {
    overview: async (signal) => {
      const [analytics, fetchStatus, jobsData, profile, followUps] = await Promise.all([
        api.analytics.get(signal),
        api.fetch.status(signal),
        api.jobs.list({ grade: 'strong', limit: 6 }, signal),
        api.profile.get(signal),
        api.applications.followups(signal),
      ]);
      return {
        analytics,
        fetchStatus,
        recentJobs: jobsData.jobs || [],
        profile,
        followUps: followUps || [],
      };
    },
  },

  jobs: {
    list: (params = {}, signal) => {
      const qs = serializeParams(params);
      return request(`/jobs${qs ? '?' + qs : ''}`, { signal });
    },
    get: (id, signal) => request(`/jobs/${id}`, { signal }),
    save: (id) => request(`/jobs/${id}/save`, { method: 'POST' }),
    reject: (id) => request(`/jobs/${id}/reject`, { method: 'POST' }),
    addToQueue: (id) => request(`/jobs/${id}/queue`, { method: 'POST' }),
    analyze: (id, jdText) =>
      request(`/jobs/${id}/analyze`, {
        method: 'POST',
        body: JSON.stringify({ jdText }),
      }),
  },

  applications: {
    list: (params = {}, signal) => {
      const qs = serializeParams(params);
      return request(`/applications${qs ? '?' + qs : ''}`, { signal });
    },
    create: (data) =>
      request('/applications', { method: 'POST', body: JSON.stringify(data) }),
    update: (id, data) =>
      request(`/applications/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id) => request(`/applications/${id}`, { method: 'DELETE' }),
    followups: (signal) => request('/applications/followups', { signal }),
    queue: (signal) => request('/applications/queue', { signal }),
    updateQueue: (id, status) =>
      request(`/applications/queue/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ status }),
      }),
    clearQueue: () => request('/applications/queue', { method: 'DELETE' }),
    exportUrl: () => `${BASE}/applications/export`,
  },

  profile: {
    get: (signal) => request('/profile', { signal }),
    update: (data) =>
      request('/profile', { method: 'PUT', body: JSON.stringify(data) }),
  },

  analytics: {
    get: (signal) => request('/analytics', { signal }),
  },

  fetch: {
    now: () => request('/fetch/now', { method: 'POST' }),
    status: (signal) => request('/fetch/status', { signal }),
  },

  research: {
    company: (name, signal) => request(`/research/${encodeURIComponent(name)}`, { signal }),
  },

  cover: {
    generate: (jobId, jdText) =>
      request('/cover/generate', {
        method: 'POST',
        body: JSON.stringify({ jobId, jdText }),
      }),
  },

  system: {
    diagnostics: (signal) => request('/system/diagnostics', { signal }),
    cleanup: (data) =>
      request('/system/cleanup', { method: 'POST', body: JSON.stringify(data) }),
  },
};
