/**
 * SkillGapChart.jsx
 * Horizontal bar chart comparing top demanded skills vs skills the user has.
 * Green bars = user has this skill. Red bars = user is missing it.
 */

import React, { useMemo } from 'react';

/**
 * @param {{
 *   topSkills: Array<{skill: string, count: number}>,
 *   profileSkills: string[]
 * }} props
 */
export default function SkillGapChart({ topSkills = [], profileSkills = [] }) {
  const profileSet = useMemo(
    () => new Set(profileSkills.map((s) => s.toLowerCase().trim())),
    [profileSkills]
  );

  if (topSkills.length === 0) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: '32px', color: 'var(--muted)' }}>
        No skill data yet — run a job fetch to see the gap chart.
      </div>
    );
  }

  const max = topSkills[0]?.count || 1;

  return (
    <div className="card">
      <div style={{ fontWeight: 600, marginBottom: 16, fontSize: 14 }}>
        Skill Gap — Top Skills in Job Listings
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {topSkills.slice(0, 12).map(({ skill, count }) => {
          const have = profileSet.has(skill.toLowerCase());
          const pct = Math.round((count / max) * 100);
          return (
            <div key={skill} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 110, fontSize: 12, color: 'var(--text)', textAlign: 'right', textTransform: 'capitalize' }}>
                {skill}
              </div>
              <div style={{ flex: 1, height: 14, background: 'var(--border)', borderRadius: 7, overflow: 'hidden' }}>
                <div
                  style={{
                    width: `${pct}%`,
                    height: '100%',
                    background: have ? 'var(--success)' : 'var(--danger)',
                    borderRadius: 7,
                    transition: 'width 0.5s ease',
                  }}
                />
              </div>
              <div style={{ width: 30, fontSize: 11, color: 'var(--muted)', textAlign: 'right' }}>
                {count}
              </div>
              <div style={{ width: 16, fontSize: 13 }}>
                {have ? '✓' : '✗'}
              </div>
            </div>
          );
        })}
      </div>
      <div style={{ display: 'flex', gap: 16, marginTop: 14, fontSize: 12 }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <span style={{ width: 10, height: 10, borderRadius: '50%', background: 'var(--success)', display: 'inline-block' }} />
          You have it
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <span style={{ width: 10, height: 10, borderRadius: '50%', background: 'var(--danger)', display: 'inline-block' }} />
          You&apos;re missing it
        </span>
      </div>
    </div>
  );
}
