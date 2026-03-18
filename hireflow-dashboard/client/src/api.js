/**
 * api.js
 * Centralised API helper — all fetch calls go through here.
 * In dev (Vite on :5173), hit Express on :3000 directly so the app works even if proxy fails.
 * In prod, use relative /api (same origin as Express).
 */

const isDev = typeof window !== 'undefined' && window.location.port === '5173';
const BASE = isDev ? 'http://localhost:3000/api' : '/api';

/**
 * @param {string} path
 * @param {RequestInit} [options]
 * @returns {Promise<any>}
 */
async function request(path, options = {}) {
  const url = path.startsWith('/') ? `${BASE}${path}` : `${BASE}/${path}`;
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options,
  });
  const text = await res.text();
  if (!res.ok) {
    const err = text.startsWith('{') ? JSON.parse(text) : { error: res.statusText };
    throw new Error(err.error || `Request failed: ${res.status}`);
  }
  return text ? JSON.parse(text) : null;
}

// ── Jobs ──────────────────────────────────────────────────────────────────
export const api = {
  jobs: {
    list: (params = {}) => {
      const qs = new URLSearchParams(params).toString();
      return request(`/jobs${qs ? '?' + qs : ''}`);
    },
    get: (id) => request(`/jobs/${id}`),
    save: (id) => request(`/jobs/${id}/save`, { method: 'POST' }),
    addToQueue: (id) => request(`/jobs/${id}/queue`, { method: 'POST' }),
    analyze: (id, jdText) =>
      request(`/jobs/${id}/analyze`, {
        method: 'POST',
        body: JSON.stringify({ jdText }),
      }),
  },

  applications: {
    list: (params = {}) => {
      const qs = new URLSearchParams(params).toString();
      return request(`/applications${qs ? '?' + qs : ''}`);
    },
    create: (data) =>
      request('/applications', { method: 'POST', body: JSON.stringify(data) }),
    update: (id, data) =>
      request(`/applications/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id) => request(`/applications/${id}`, { method: 'DELETE' }),
    followups: () => request('/applications/followups'),
    queue: () => request('/applications/queue'),
    updateQueue: (id, status) =>
      request(`/applications/queue/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ status }),
      }),
    clearQueue: () => request('/applications/queue', { method: 'DELETE' }),
    exportUrl: () => `${BASE}/applications/export`,
  },

  profile: {
    get: () => request('/profile'),
    update: (data) =>
      request('/profile', { method: 'PUT', body: JSON.stringify(data) }),
  },

  analytics: {
    get: () => request('/analytics'),
  },

  fetch: {
    now: () => request('/fetch/now', { method: 'POST' }),
    status: () => request('/fetch/status'),
  },

  research: {
    company: (name) => request(`/research/${encodeURIComponent(name)}`),
  },

  cover: {
    generate: (jobId, jdText) =>
      request('/cover/generate', {
        method: 'POST',
        body: JSON.stringify({ jobId, jdText }),
      }),
  },
};
