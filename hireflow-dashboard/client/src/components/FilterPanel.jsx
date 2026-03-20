/**
 * FilterPanel.jsx
 * Left-sidebar filter panel for the Jobs page.
 */

import React from 'react';

const PORTALS = ['naukri', 'linkedin', 'internshala', 'foundit', 'telegram', 'indeed', 'glassdoor', 'remoteok'];
const GRADES = ['strong', 'good', 'weak'];
const TRAFFIC = ['green', 'yellow', 'red'];
const STATUSES = [
  { value: 'unapplied', label: 'Not Applied' },
  { value: '', label: 'All' },
  { value: 'new', label: 'New' },
  { value: 'saved', label: 'Saved' },
  { value: 'applied', label: 'Applied' },
  { value: 'rejected', label: 'Rejected' },
];

/**
 * @param {{
 *   filters: Object,
 *   onChange: (key: string, value: any) => void,
 *   onClear: () => void,
 * }} props
 */
export default function FilterPanel({ filters, onChange, onClear }) {
  return (
    <div className="card" style={{ width: '100%', minWidth: 200, maxWidth: 240, display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontWeight: 700, fontSize: 13 }}>Filters</span>
        <button className="btn btn-ghost btn-sm" onClick={onClear}>Clear</button>
      </div>

      {/* Keyword search */}
      <div className="form-group" style={{ margin: 0 }}>
        <label className="form-label">Keyword</label>
        <input
          placeholder="Search jobs…"
          value={filters.keyword || ''}
          onChange={(e) => onChange('keyword', e.target.value)}
        />
      </div>

      {/* Location */}
      <div className="form-group" style={{ margin: 0 }}>
        <label className="form-label">Location</label>
        <input
          placeholder="Bangalore, Remote…"
          value={filters.location || ''}
          onChange={(e) => onChange('location', e.target.value)}
        />
      </div>

      {/* Salary range */}
      <div className="form-group" style={{ margin: 0 }}>
        <label className="form-label">Salary (LPA)</label>
        <div style={{ display: 'flex', gap: 6 }}>
          <input
            type="number"
            min="0"
            step="0.5"
            placeholder="Min"
            value={filters.minLpa || ''}
            onChange={(e) => onChange('minLpa', e.target.value)}
          />
          <input
            type="number"
            min="0"
            step="0.5"
            placeholder="Max"
            value={filters.maxLpa || ''}
            onChange={(e) => onChange('maxLpa', e.target.value)}
          />
        </div>
      </div>

      <div className="form-group" style={{ margin: 0 }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13 }}>
          <input
            type="checkbox"
            style={{ width: 'auto', accentColor: 'var(--accent)' }}
            checked={!!filters.fresherOnly}
            onChange={(e) => onChange('fresherOnly', e.target.checked)}
          />
          Fresher-friendly only (good for 2023 grads)
        </label>
      </div>

      <div className="form-group" style={{ margin: 0 }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13 }}>
          <input
            type="checkbox"
            style={{ width: 'auto', accentColor: 'var(--accent)' }}
            checked={!!filters.excludeInternships}
            onChange={(e) => onChange('excludeInternships', e.target.checked)}
          />
          Exclude internships
        </label>
      </div>

      {/* Status */}
      <div className="form-group" style={{ margin: 0 }}>
        <label className="form-label">Status</label>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {STATUSES.map(({ value, label }) => (
            <label key={value} style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13 }}>
              <input
                type="radio"
                name="status"
                style={{ width: 'auto', accentColor: 'var(--accent)' }}
                checked={filters.status === value}
                onChange={() => onChange('status', value)}
              />
              {label}
            </label>
          ))}
        </div>
      </div>

      {/* Grade */}
      <div className="form-group" style={{ margin: 0 }}>
        <label className="form-label">Match Grade</label>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {GRADES.map((g) => (
            <label key={g} style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13 }}>
              <input
                type="checkbox"
                style={{ width: 'auto', accentColor: 'var(--accent)' }}
                checked={(filters.grades || []).includes(g)}
                onChange={(e) => {
                  const current = filters.grades || [];
                  onChange('grades', e.target.checked ? [...current, g] : current.filter((x) => x !== g));
                }}
              />
              <span className={`badge ${g === 'strong' ? 'badge-strong' : g === 'good' ? 'badge-good' : 'badge-weak'}`}>
                {g}
              </span>
            </label>
          ))}
        </div>
      </div>

      {/* Traffic light */}
      <div className="form-group" style={{ margin: 0 }}>
        <label className="form-label">Apply Signal</label>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {[
            { value: 'green',  label: '🟢 Apply Now' },
            { value: 'yellow', label: '🟡 Consider' },
            { value: 'red',    label: '🔴 Skip' },
          ].map(({ value, label }) => (
            <label key={value} style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13 }}>
              <input
                type="checkbox"
                style={{ width: 'auto', accentColor: 'var(--accent)' }}
                checked={(filters.traffic || []).includes(value)}
                onChange={(e) => {
                  const current = filters.traffic || [];
                  onChange('traffic', e.target.checked ? [...current, value] : current.filter((x) => x !== value));
                }}
              />
              {label}
            </label>
          ))}
        </div>
      </div>

      {/* Portal */}
      <div className="form-group" style={{ margin: 0 }}>
        <label className="form-label">Portal</label>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {PORTALS.map((p) => (
            <label key={p} style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13 }}>
              <input
                type="checkbox"
                style={{ width: 'auto', accentColor: 'var(--accent)' }}
                checked={(filters.portals || []).includes(p)}
                onChange={(e) => {
                  const current = filters.portals || [];
                  onChange('portals', e.target.checked ? [...current, p] : current.filter((x) => x !== p));
                }}
              />
              {p}
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}
