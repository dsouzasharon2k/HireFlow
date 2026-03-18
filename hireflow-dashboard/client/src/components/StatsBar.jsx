/**
 * StatsBar.jsx
 * Displays a row of stat cards (Total Jobs, Strong Matches, Applied, Interviews).
 */

import React from 'react';

/**
 * @param {{ stats: Array<{label: string, value: number|string, delta?: string, color?: string}> }} props
 */
export default function StatsBar({ stats = [] }) {
  return (
    <div className="stats-grid">
      {stats.map((s) => (
        <div className="stat-card" key={s.label}>
          <div className="stat-value" style={s.color ? { color: s.color } : {}}>
            {s.value ?? '—'}
          </div>
          <div className="stat-label">{s.label}</div>
          {s.delta && <div className="stat-delta">{s.delta}</div>}
        </div>
      ))}
    </div>
  );
}
