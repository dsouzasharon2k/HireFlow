/**
 * Settings.jsx
 * App settings: Claude API key, skip rules, scraper schedule,
 * notification preferences, and data management.
 */

import React, { useState, useEffect } from 'react';
import { api } from '../api';

export default function Settings() {
  const [profile, setProfile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);

  useEffect(() => {
    api.profile.get().then(setProfile).catch(console.error);
  }, []);

  function update(field, value) {
    setProfile((prev) => ({ ...prev, [field]: value }));
    setSaved(false);
  }

  async function handleSave() {
    setSaving(true);
    setError('');
    try {
      const updated = await api.profile.update({
        claude_api_key: profile.claude_api_key,
        skip_experience_above: profile.skip_experience_above,
        prefer_company_size: profile.prefer_company_size,
        scraper_schedule: profile.scraper_schedule,
        notifications_enabled: profile.notifications_enabled,
      });
      setProfile((p) => ({ ...p, ...updated }));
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
            Used only for cover note generation. Stored locally in your SQLite database — never sent anywhere else.
            Get a free key at <a href="https://console.anthropic.com" target="_blank" rel="noreferrer">console.anthropic.com</a>.
          </p>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              type={showApiKey ? 'text' : 'password'}
              value={profile.claude_api_key || ''}
              onChange={(e) => update('claude_api_key', e.target.value)}
              placeholder="sk-ant-..."
              style={{ flex: 1 }}
            />
            <button className="btn btn-ghost btn-sm" onClick={() => setShowApiKey(!showApiKey)}>
              {showApiKey ? 'Hide' : 'Show'}
            </button>
          </div>
          {!profile.claude_api_key && (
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
        </div>
      </div>
    </div>
  );
}
