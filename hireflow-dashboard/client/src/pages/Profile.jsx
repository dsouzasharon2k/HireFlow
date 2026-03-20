/**
 * Profile.jsx
 * User profile form — skills, target roles, locations, experience.
 * Also shows which skills to add based on current job listings.
 */

import React, { useState, useEffect } from 'react';
import { api } from '../api';

function TagInput({ label, value, onChange, placeholder }) {
  const tags = Array.isArray(value) ? value : [];
  const [input, setInput] = useState('');

  function addTag(tag) {
    const trimmed = tag.trim();
    if (trimmed && !tags.includes(trimmed)) {
      onChange([...tags, trimmed]);
    }
    setInput('');
  }

  function removeTag(tag) {
    onChange(tags.filter((t) => t !== tag));
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTag(input);
    } else if (e.key === 'Backspace' && !input && tags.length > 0) {
      removeTag(tags[tags.length - 1]);
    }
  }

  return (
    <div className="form-group">
      <label className="form-label">{label}</label>
      <div className="skills-wrap">
        {tags.map((tag) => (
          <span key={tag} className="skill-tag">
            {tag}
            <button className="skill-tag-remove" onClick={() => removeTag(tag)}>x</button>
          </span>
        ))}
        <input
          className="skills-input"
          value={input}
          placeholder={placeholder || 'Type and press Enter...'}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={() => input && addTag(input)}
        />
      </div>
      <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 3 }}>
        Press Enter or comma to add
      </div>
    </div>
  );
}

export default function Profile() {
  const [profile, setProfile] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api.profile.get(), api.analytics.get()])
      .then(([p, a]) => {
        setProfile(p);
        setAnalytics(a);
      })
      .catch(console.error);
  }, []);

  function update(field, value) {
    setProfile((prev) => ({ ...prev, [field]: value }));
    setSaved(false);
  }

  async function handleSave() {
    setSaving(true);
    setError('');
    try {
      const updated = await api.profile.update(profile);
      setProfile(updated);
      setSaved(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (!profile) {
    return (
      <div className="page">
        <div style={{ color: 'var(--muted)' }}>Loading profile...</div>
      </div>
    );
  }

  const skillSet = new Set((profile.skills || []).map((s) => s.toLowerCase().trim()));
  const suggestedSkills = (analytics?.skillsYouAreMissing || [])
    .filter(({ skill }) => !skillSet.has(skill.toLowerCase()))
    .slice(0, 6);

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-title">Profile</div>
          <div className="page-subtitle">Your skills and preferences drive match scores</div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {saved && <span style={{ color: 'var(--success)', fontSize: 13 }}>Saved</span>}
          {error && <span style={{ color: 'var(--danger)', fontSize: 13 }}>{error}</span>}
          <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
            {saving ? 'Saving...' : 'Save Profile'}
          </button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
        <div>
          <div className="card" style={{ marginBottom: 16 }}>
            <div style={{ fontWeight: 700, marginBottom: 14, fontSize: 14 }}>Personal Info</div>

            <div className="form-group">
              <label className="form-label">Full Name</label>
              <input
                value={profile.name || ''}
                onChange={(e) => update('name', e.target.value)}
                placeholder="Your name"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Email</label>
              <input
                type="email"
                value={profile.email || ''}
                onChange={(e) => update('email', e.target.value)}
                placeholder="you@example.com"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Phone</label>
              <input
                value={profile.phone || ''}
                onChange={(e) => update('phone', e.target.value)}
                placeholder="+91 98765 43210"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Current City</label>
              <input
                value={profile.city || ''}
                onChange={(e) => update('city', e.target.value)}
                placeholder="Pune"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Degree</label>
              <input
                value={profile.degree || 'MCA'}
                onChange={(e) => update('degree', e.target.value)}
                placeholder="MCA"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Graduation Year</label>
              <input
                type="number"
                min="2015"
                max="2035"
                value={profile.graduation_year || 2023}
                onChange={(e) => update('graduation_year', parseInt(e.target.value, 10) || 2023)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Notice Period</label>
              <select
                value={profile.notice_period || 'Immediate'}
                onChange={(e) => update('notice_period', e.target.value)}
              >
                <option>Immediate</option>
                <option>15 days</option>
                <option>30 days</option>
                <option>60 days</option>
                <option>90 days</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Experience (years)</label>
              <input
                type="number"
                min="0"
                max="5"
                step="0.5"
                value={profile.experience_years || 0}
                onChange={(e) => update('experience_years', parseFloat(e.target.value))}
              />
            </div>
          </div>

          <div className="card">
            <div style={{ fontWeight: 700, marginBottom: 14, fontSize: 14 }}>Resume Variants</div>
            <TagInput
              label="Resume file names"
              value={profile.resume_variants || []}
              onChange={(v) => update('resume_variants', v)}
              placeholder="Resume_DevOps_v2.pdf"
            />
            <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
              Used by the JD Analyzer to recommend which resume to send.
            </div>
          </div>
        </div>

        <div>
          <div className="card" style={{ marginBottom: 16 }}>
            <div style={{ fontWeight: 700, marginBottom: 14, fontSize: 14 }}>Skills and Targets</div>

            <TagInput
              label="Your Skills"
              value={profile.skills || []}
              onChange={(v) => update('skills', v)}
              placeholder="Docker, Java, Kubernetes..."
            />

            <TagInput
              label="Target Roles"
              value={profile.target_roles || []}
              onChange={(v) => update('target_roles', v)}
              placeholder="DevOps Engineer, Backend Developer..."
            />

            <TagInput
              label="Preferred Locations"
              value={profile.preferred_locations || []}
              onChange={(v) => update('preferred_locations', v)}
              placeholder="Bangalore, Remote, Pune..."
            />

            <TagInput
              label="Exclude Keywords (in job titles)"
              value={profile.exclude_keywords || []}
              onChange={(v) => update('exclude_keywords', v)}
              placeholder="Senior, Lead, Manager..."
            />
          </div>

          {suggestedSkills.length > 0 && (
            <div
              className="card"
              style={{ borderColor: 'var(--accent)', background: 'rgba(99,102,241,0.05)' }}
            >
              <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 8, color: 'var(--accent)' }}>
                Add These to Improve Your Matches
              </div>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 10 }}>
                These appear frequently in jobs matching your target roles:
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {suggestedSkills.map(({ skill, count }) => (
                  <button
                    key={skill}
                    className="tag tag-blue"
                    style={{ cursor: 'pointer', border: '1px solid var(--accent)' }}
                    onClick={() => update('skills', [...(profile.skills || []), skill])}
                    title={`Appears in ${count} job listings - click to add`}
                  >
                    + {skill} ({count} jobs)
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
