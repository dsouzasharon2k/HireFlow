/**
 * StatsBar.jsx
 * Displays a row of stat cards (Total Jobs, Strong Matches, Applied, Interviews).
 */

import React from 'react';

/**
 * @param {{ stats: Array<{label: string, value: number|string, delta?: string, color?: string, icon?: string}> }} props
 */
export default function StatsBar({ stats = [] }) {
  return (
    <div className="stats-grid">
      {stats.map((s) => (
        <div className="stat-card" key={s.label}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 6,
            }}
          >
            <div className="stat-label">{s.label}</div>
            {s.icon && (
              <span style={{ fontSize: 16, opacity: 0.9 }} aria-hidden="true">
                {s.icon}
              </span>
            )}
          </div>
          <div className="stat-value" style={s.color ? { color: s.color } : {}}>
            {s.value ?? '—'}
          </div>
          {s.delta && <div className="stat-delta">{s.delta}</div>}
        </div>
      ))}
    </div>
  );
}
