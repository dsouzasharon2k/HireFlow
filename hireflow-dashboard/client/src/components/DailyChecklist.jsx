/**
 * DailyChecklist.jsx
 * Daily job-hunt task checklist that resets each day.
 * State is persisted in localStorage keyed by date.
 */

import React, { useState, useEffect } from 'react';

const TASKS = [
  { id: 'naukri',      label: 'Check Naukri alerts + apply',          tier: 'Daily', emoji: '🔴' },
  { id: 'linkedin',    label: 'LinkedIn Easy Apply (5-10 jobs)',      tier: 'Daily', emoji: '🔵' },
  { id: 'dashboard',   label: 'Review HireFlow strong matches',      tier: 'Daily', emoji: '🟢' },
  { id: 'hirist',      label: 'Check Hirist for new roles',          tier: '2-3 days', emoji: '🟠' },
  { id: 'unstop',      label: 'Check Unstop for hiring challenges',  tier: '2-3 days', emoji: '🟡' },
  { id: 'wellfound',   label: 'Browse Wellfound (startups + remote)',tier: 'Weekly', emoji: '🟣' },
  { id: 'relocate',    label: 'Check Relocate.me (abroad, visa-sponsored)', tier: 'Weekly', emoji: '🌍' },
  { id: 'wwr',         label: 'We Work Remotely (global remote)',    tier: 'Weekly', emoji: '🌐' },
  { id: 'upwork',      label: 'Send 2-3 Upwork proposals',          tier: 'Freelance', emoji: '💼' },
  { id: 'glassdoor',   label: 'Glassdoor/AmbitionBox research before interviews', tier: 'Research', emoji: '🔍' },
];

function getToday() {
  return new Date().toISOString().slice(0, 10);
}

function getStorageKey() {
  return `hireflow_checklist_${getToday()}`;
}

export default function DailyChecklist() {
  const [checked, setChecked] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(getStorageKey()) || '{}');
    } catch {
      return {};
    }
  });

  useEffect(() => {
    localStorage.setItem(getStorageKey(), JSON.stringify(checked));
  }, [checked]);

  function toggle(id) {
    setChecked((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  const done = Object.values(checked).filter(Boolean).length;
  const total = TASKS.length;
  const pct = Math.round((done / total) * 100);

  const dayOfWeek = new Date().getDay();
  const isEvenDay = dayOfWeek % 2 === 0;
  const isWeeklyDay = dayOfWeek === 1 || dayOfWeek === 5;

  const visibleTasks = TASKS.filter((t) => {
    if (t.tier === 'Daily') return true;
    if (t.tier === '2-3 days') return isEvenDay;
    if (t.tier === 'Weekly') return isWeeklyDay;
    return true;
  });

  return (
    <div className="card" style={{ marginBottom: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <div style={{ fontWeight: 700, fontSize: 14 }}>
          Daily Checklist
          <span style={{ fontWeight: 400, fontSize: 12, color: 'var(--muted)', marginLeft: 8 }}>
            {getToday()}
          </span>
        </div>
        <span style={{ fontSize: 12, color: pct === 100 ? 'var(--success)' : 'var(--muted)' }}>
          {done}/{visibleTasks.length} done ({pct}%)
        </span>
      </div>

      <div className="score-bar-wrap" style={{ marginBottom: 12 }}>
        <div className="score-bar-track">
          <div
            className="score-bar-fill strong"
            style={{ width: `${(done / visibleTasks.length) * 100}%`, transition: 'width 0.3s' }}
          />
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {visibleTasks.map((task) => (
          <label
            key={task.id}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              cursor: 'pointer',
              fontSize: 13,
              opacity: checked[task.id] ? 0.5 : 1,
              textDecoration: checked[task.id] ? 'line-through' : 'none',
            }}
          >
            <input
              type="checkbox"
              checked={!!checked[task.id]}
              onChange={() => toggle(task.id)}
              style={{ width: 'auto', accentColor: 'var(--success)' }}
            />
            <span>{task.emoji} {task.label}</span>
            <span style={{
              fontSize: 10, marginLeft: 'auto', padding: '1px 6px', borderRadius: 4,
              background: 'var(--bg2)', color: 'var(--muted)', border: '1px solid var(--border)',
            }}>
              {task.tier}
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}
