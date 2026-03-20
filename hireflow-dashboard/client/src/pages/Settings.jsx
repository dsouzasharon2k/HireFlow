/**
 * Settings.jsx
 * App settings: Claude API key, skip rules, scraper schedule,
 * notification preferences, and data management.
 */

import React, { useState, useEffect } from 'react';
import { api } from '../api';

export default function Settings() {
  const [profile, setProfile] = useState(null);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [apiKeyDirty, setApiKeyDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);
  const [appPassword, setAppPassword] = useState(() => localStorage.getItem('hireflow_app_password') || '');
  const [diagnostics, setDiagnostics] = useState(null);
  const [diagLoading, setDiagLoading] = useState(false);
  const [diagError, setDiagError] = useState('');
  const [cleanupRunning, setCleanupRunning] = useState(false);

  const securityChecks = profile
    ? [
        {
          label: 'API auth gate enabled on server (APP_PASSWORD)',
          ok: profile.security?.app_password_enabled === 1,
          hint: 'Set APP_PASSWORD in server env to require auth on /api routes.',
        },
        {
          label: 'Client auth header configured locally',
          ok: appPassword.trim().length > 0,
          hint: 'Store the same APP_PASSWORD in Local API Password Header below.',
        },
        {
          label: 'Claude key encrypted at rest',
          ok: profile.security?.encryption_at_rest_enabled === 1,
          hint: 'Stored with AES-256-GCM before writing to SQLite.',
        },
        {
          label: 'Claude key currently configured',
          ok: profile.has_claude_api_key === 1,
          hint: 'Optional. Needed only for AI-generated cover notes.',
        },
      ]
    : [];

  useEffect(() => {
    api.profile.get().then(setProfile).catch(console.error);
    loadDiagnostics();
  }, []);

  async function loadDiagnostics() {
    setDiagLoading(true);
    setDiagError('');
    try {
      const d = await api.system.diagnostics();
      setDiagnostics(d);
    } catch (err) {
      setDiagError(err.message);
    } finally {
      setDiagLoading(false);
    }
  }

  function update(field, value) {
    setProfile((prev) => ({ ...prev, [field]: value }));
    setSaved(false);
  }

  async function handleSave() {
    setSaving(true);
    setError('');
    try {
      const payload = {
        skip_experience_above: profile.skip_experience_above,
        prefer_company_size: profile.prefer_company_size,
        scraper_schedule: profile.scraper_schedule,
        notifications_enabled: profile.notifications_enabled,
      };
      if (apiKeyDirty) payload.claude_api_key = apiKeyInput;
      const updated = await api.profile.update(payload);
      setProfile((p) => ({ ...p, ...updated }));
      if (apiKeyDirty) {
        setApiKeyInput('');
        setApiKeyDirty(false);
      }
      setSaved(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (!profile) return <div className="page"><div style={{ color: 'var(--muted)' }}>Loading…</div></div>;

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-title">Settings</div>
          <div className="page-subtitle">Configure HireFlow behaviour</div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {saved && <span style={{ color: 'var(--success)', fontSize: 13 }}>✓ Saved</span>}
          {error && <span style={{ color: 'var(--danger)', fontSize: 13 }}>{error}</span>}
          <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
            {saving ? 'Saving…' : 'Save Settings'}
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 600 }}>

        {/* Claude API Key */}
        <div className="card">
          <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 12 }}>
            Claude API Key <span style={{ color: 'var(--muted)', fontWeight: 400, fontSize: 12 }}>(optional)</span>
          </div>
          <p style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 12 }}>
            Used only for cover note generation. Stored encrypted in your local SQLite database.
            Get a free key at <a href="https://console.anthropic.com" target="_blank" rel="noreferrer">console.anthropic.com</a>.
          </p>
          {profile.has_claude_api_key === 1 && !apiKeyDirty && (
            <div style={{ fontSize: 12, color: 'var(--success)', marginBottom: 8 }}>
              Key is configured. Enter a new key below to rotate or clear.
            </div>
          )}
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              type={showApiKey ? 'text' : 'password'}
              value={apiKeyInput}
              onChange={(e) => { setApiKeyInput(e.target.value); setApiKeyDirty(true); }}
              placeholder={profile.has_claude_api_key === 1 ? 'Enter new key or leave unchanged' : 'sk-ant-...'}
              style={{ flex: 1 }}
            />
            <button className="btn btn-ghost btn-sm" onClick={() => setShowApiKey(!showApiKey)}>
              {showApiKey ? 'Hide' : 'Show'}
            </button>
          </div>
          {profile.has_claude_api_key !== 1 && !apiKeyInput && (
            <div style={{ fontSize: 12, color: 'var(--warning)', marginTop: 6 }}>
              No key set — cover notes will use fill-in-the-blank templates instead.
            </div>
          )}
        </div>

        {/* Smart skip rules */}
        <div className="card">
          <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 12 }}>Smart Apply Rules</div>
          <p style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 14 }}>
            These rules control the traffic-light signal on job cards.
          </p>

          <div className="form-group">
            <label className="form-label">Skip if experience required above (years)</label>
            <input
              type="number"
              min="0"
              max="10"
              value={profile.skip_experience_above ?? 2}
              onChange={(e) => update('skip_experience_above', parseInt(e.target.value))}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Preferred company size</label>
            <select
              value={profile.prefer_company_size || 'any'}
              onChange={(e) => update('prefer_company_size', e.target.value)}
            >
              <option value="any">Any</option>
              <option value="startup">Startup (1–500)</option>
              <option value="mid">Mid-size (500–5000)</option>
              <option value="enterprise">Enterprise (5000+)</option>
            </select>
          </div>
        </div>

        {/* Scraper schedule */}
        <div className="card">
          <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 12 }}>Scraper Schedule</div>
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">Auto-fetch frequency</label>
            <select
              value={profile.scraper_schedule || '6h'}
              onChange={(e) => update('scraper_schedule', e.target.value)}
            >
              <option value="6h">Every 6 hours</option>
              <option value="12h">Every 12 hours</option>
              <option value="manual">Manual only</option>
            </select>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
              Restart the server for this to take effect.
            </div>
          </div>
        </div>

        {/* Notifications */}
        <div className="card">
          <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 12 }}>Notifications</div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontSize: 13 }}>
            <input
              type="checkbox"
              style={{ width: 'auto', accentColor: 'var(--accent)' }}
              checked={profile.notifications_enabled === 1}
              onChange={(e) => update('notifications_enabled', e.target.checked ? 1 : 0)}
            />
            Enable desktop notifications (daily digest + follow-up reminders)
          </label>
        </div>

        {/* Data management */}
        <div className="card" style={{ borderColor: 'var(--danger)', background: 'rgba(239,68,68,0.04)' }}>
          <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 12, color: 'var(--danger)' }}>
            Data Management
          </div>
          <p style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 14 }}>
            All data is stored at <code style={{ background: 'var(--bg2)', padding: '2px 6px', borderRadius: 4, fontSize: 12 }}>~/hireflow/hireflow.db</code>.
            You can back it up by copying that file.
          </p>
          <div style={{ display: 'flex', gap: 8 }}>
            <a
              href="/api/applications/export"
              className="btn btn-ghost btn-sm"
              download
            >
              ↓ Export Applications CSV
            </a>
          </div>
          <div style={{ marginTop: 14, borderTop: '1px solid var(--border)', paddingTop: 12 }}>
            <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 8 }}>Local API Password Header</div>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 8 }}>
              If server env `APP_PASSWORD` is set, store the same value here so requests include `x-app-password`.
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                type="password"
                value={appPassword}
                onChange={(e) => setAppPassword(e.target.value)}
                placeholder="Optional local API password"
                style={{ flex: 1 }}
              />
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  localStorage.setItem('hireflow_app_password', appPassword);
                  setSaved(true);
                  loadDiagnostics();
                }}
              >
                Save Local
              </button>
            </div>
          </div>
        </div>

        {/* Security checklist */}
        <div className="card" style={{ borderColor: 'var(--accent)', background: 'rgba(99,102,241,0.05)' }}>
          <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 10 }}>Security Setup Checklist</div>
          <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 10 }}>
            Use this section while demoing to interviewers. Green checks show current hardening status.
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {securityChecks.map((item) => (
              <div
                key={item.label}
                className="card"
                style={{
                  padding: 10,
                  borderColor: item.ok ? 'var(--success)' : 'var(--warning)',
                  background: item.ok ? 'rgba(16,185,129,0.08)' : 'rgba(245,158,11,0.08)',
                }}
              >
                <div style={{ fontSize: 13, fontWeight: 600 }}>
                  {item.ok ? '✓' : '•'} {item.label}
                </div>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>{item.hint}</div>
              </div>
            ))}
          </div>
          <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 10 }}>
            Recommended env vars: <code>APP_PASSWORD</code>, <code>HIREFLOW_SECRET</code>, <code>ALLOWED_ORIGINS</code>.
          </div>
        </div>

        {/* Diagnostics for support + interview demos */}
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <div style={{ fontWeight: 700, fontSize: 14 }}>Troubleshooting & Diagnostics</div>
            <button className="btn btn-ghost btn-sm" onClick={loadDiagnostics} disabled={diagLoading}>
              {diagLoading ? 'Refreshing…' : 'Refresh'}
            </button>
          </div>
          {diagError && <div style={{ color: 'var(--danger)', fontSize: 12, marginBottom: 8 }}>{diagError}</div>}
          {!diagnostics && !diagError && (
            <div style={{ color: 'var(--muted)', fontSize: 12 }}>No diagnostics loaded yet.</div>
          )}
          {diagnostics && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="card" style={{ padding: 10 }}>
                <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 4 }}>Runtime</div>
                <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                  Fetch in progress: {diagnostics.runtime.fetchInProgress ? 'Yes' : 'No'} · Schedule: {diagnostics.runtime.scraperSchedule}
                </div>
                <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                  Jobs: {diagnostics.data.jobsCount} · Queue: {diagnostics.data.pendingQueue} · Follow-ups: {diagnostics.data.pendingFollowups}
                </div>
              </div>
              <div className="card" style={{ padding: 10 }}>
                <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 4 }}>Security Environment</div>
                <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                  Auth gate: {diagnostics.env.authGateEnabled ? 'Enabled' : 'Disabled'} · Allowed origins env: {diagnostics.env.allowedOriginsConfigured ? 'Set' : 'Default'}
                </div>
                <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                  Encryption secret from env: {diagnostics.env.encryptionSecretFromEnv ? 'Yes' : 'Using local generated secret'}
                </div>
              </div>
              <div className="card" style={{ padding: 10 }}>
                <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>Portal Health</div>
                {(diagnostics.portalHealth || []).length === 0 ? (
                  <div style={{ fontSize: 12, color: 'var(--muted)' }}>No portal health data yet.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {diagnostics.portalHealth.map((p) => (
                      <div key={p.portal} style={{ fontSize: 12, color: 'var(--muted)' }}>
                        <strong style={{ color: 'var(--text)' }}>{p.portal}</strong> - success {p.successRatePct}% · zero-streak {p.zeroYieldStreak} · last {p.lastJobsFound} jobs
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="card" style={{ padding: 10, borderColor: 'var(--warning)', background: 'rgba(245,158,11,0.08)' }}>
                <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>Scraper TODO List (0-yield / failing portals)</div>
                {(diagnostics.scraperTodo || []).length === 0 ? (
                  <div style={{ fontSize: 12, color: 'var(--muted)' }}>No items right now.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {diagnostics.scraperTodo.map((t) => (
                      <div key={`${t.portal}-${t.reason}`} style={{ fontSize: 12 }}>
                        - <strong>{t.portal}</strong>: <span style={{ color: 'var(--muted)' }}>{t.reason}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => navigator.clipboard.writeText(JSON.stringify(diagnostics, null, 2))}
                >
                  Copy Diagnostics JSON
                </button>
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={async () => {
                    setCleanupRunning(true);
                    try {
                      await api.system.cleanup({ cacheOlderThanDays: 30, fetchLogOlderThanDays: 30 });
                      await loadDiagnostics();
                    } finally {
                      setCleanupRunning(false);
                    }
                  }}
                  disabled={cleanupRunning}
                >
                  {cleanupRunning ? 'Cleaning…' : 'Run 30-day Cleanup'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
