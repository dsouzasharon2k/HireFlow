/**
 * JobCard.jsx
 * Displays a single job listing card with:
 * - Traffic light indicator
 * - Match score bar
 * - Matched / missing skill tags
 * - Action buttons: Save, Mark Applied, Add to Queue, Analyze JD, Cover Note, Research
 */

import React, { useState } from 'react';
import { api } from '../api';

const TRAFFIC = {
  green:    { emoji: '🟢', label: 'Apply Now',  cls: 'traffic-green' },
  yellow:   { emoji: '🟡', label: 'Consider',   cls: 'traffic-yellow' },
  red:      { emoji: '🔴', label: 'Skip',        cls: 'traffic-red' },
  research: { emoji: '⚪', label: 'Research',    cls: 'text-muted' },
};

/**
 * @param {{
 *   job: Object,
 *   onSaved?: () => void,
 *   onApplied?: () => void,
 *   onAnalyze?: (job: Object) => void,
 *   onResearch?: (company: string) => void,
 *   onCoverNote?: (job: Object) => void,
 * }} props
 */
export default function JobCard({
  job,
  onSaved,
  onApplied,
  onAnalyze,
  onResearch,
  onCoverNote,
}) {
  const [saving, setSaving] = useState(false);
  const [queuing, setQueuing] = useState(false);
  const [saved, setSaved] = useState(job.is_saved === 1);
  const [applied, setApplied] = useState(job.is_applied === 1);
  const [inQueue, setInQueue] = useState(job.in_queue === 1);

  const traffic = TRAFFIC[job.traffic_light] || TRAFFIC.red;
  const matchedSkills = Array.isArray(job.matched_skills) ? job.matched_skills : [];
  const missingSkills = Array.isArray(job.missing_skills) ? job.missing_skills : [];

  async function handleSave() {
    if (saved) return;
    setSaving(true);
    try {
      await api.jobs.save(job.id);
      setSaved(true);
      onSaved?.();
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  }

  async function handleMarkApplied() {
    try {
      await api.applications.create({
        jobId: job.id,
        company: job.company,
        role: job.title,
        portal: job.portal,
        url: job.url,
        status: 'Applied',
        applied_date: new Date().toISOString().slice(0, 10),
      });
      setApplied(true);
      setSaved(true);
      onApplied?.();
    } catch (err) {
      console.error(err);
    }
  }

  async function handleQueue() {
    setQueuing(true);
    try {
      await api.jobs.addToQueue(job.id);
      setInQueue(true);
    } catch (err) {
      console.error(err);
    } finally {
      setQueuing(false);
    }
  }

  const portalColors = {
    naukri:     '#ff6524',
    linkedin:   '#0077b5',
    internshala:'#00aeef',
    foundit:    '#f05a28',
    telegram:   '#26a5e4',
    cutshort:   '#6366f1',
    indeed:     '#2164f3',
    glassdoor:  '#0daa4e',
    remoteok:   '#ff4742',
  };

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {/* Header row */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <a
            href={job.url}
            target="_blank"
            rel="noreferrer"
            style={{ fontWeight: 700, fontSize: 14, color: 'var(--text)', display: 'block' }}
            className="truncate"
            title={job.title}
          >
            {job.title}
          </a>
          <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 2 }}>
            {job.company}
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, flexShrink: 0 }}>
          <span
            className={`badge ${job.grade === 'strong' ? 'badge-strong' : job.grade === 'good' ? 'badge-good' : 'badge-weak'}`}
            title={`Match score: ${job.match_score}`}
          >
            {job.match_score}%
          </span>
          <span className={`${traffic.cls}`} style={{ fontSize: 12 }}>
            {traffic.emoji} {traffic.label}
          </span>
        </div>
      </div>

      {/* Status badges */}
      {(applied || saved || inQueue) && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {applied && (
            <span style={{
              fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 4,
              background: '#10b98120', color: '#10b981', letterSpacing: 0.5,
            }}>APPLIED</span>
          )}
          {saved && !applied && (
            <span style={{
              fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 4,
              background: '#6366f120', color: '#6366f1', letterSpacing: 0.5,
            }}>SAVED</span>
          )}
          {inQueue && (
            <span style={{
              fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 4,
              background: '#f59e0b20', color: '#f59e0b', letterSpacing: 0.5,
            }}>IN QUEUE</span>
          )}
        </div>
      )}

      {/* Meta row */}
      <div style={{ display: 'flex', gap: 12, fontSize: 12, color: 'var(--muted)', flexWrap: 'wrap' }}>
        {job.location && <span>📍 {job.location}</span>}
        {job.experience_required && <span>🎓 {job.experience_required}</span>}
        {job.salary && <span>💰 {job.salary}</span>}
        {job.posted_date && <span>🕐 {job.posted_date}</span>}
        <span
          className="badge badge-portal"
          style={{ background: `${portalColors[job.portal] || '#6366f1'}22`, color: portalColors[job.portal] || 'var(--accent)' }}
        >
          {job.portal}
        </span>
      </div>

      {/* Score bar */}
      <div className="score-bar-wrap">
        <div className="score-bar-track">
          <div
            className={`score-bar-fill ${job.grade}`}
            style={{ width: `${job.match_score}%` }}
          />
        </div>
      </div>

      {/* Skill tags */}
      {(matchedSkills.length > 0 || missingSkills.length > 0) && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          {matchedSkills.slice(0, 5).map((s) => (
            <span key={s} className="tag tag-green">{s}</span>
          ))}
          {missingSkills.slice(0, 3).map((s) => (
            <span key={s} className="tag tag-red">−{s}</span>
          ))}
          {missingSkills.length > 3 && (
            <span className="tag tag-red">+{missingSkills.length - 3} more</span>
          )}
        </div>
      )}

      {/* Action buttons */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
        <a href={job.url} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm">
          View ↗
        </a>

        <button
          className={`btn btn-sm ${saved ? 'btn-secondary' : 'btn-primary'}`}
          onClick={handleSave}
          disabled={saving || saved}
        >
          {saved ? '✓ Saved' : saving ? '…' : 'Save'}
        </button>

        <button
          className={`btn btn-sm ${applied ? 'btn-success' : 'btn-ghost'}`}
          onClick={handleMarkApplied}
          disabled={applied}
        >
          {applied ? '✓ Applied' : 'Mark Applied'}
        </button>

        <button
          className={`btn btn-sm btn-ghost ${inQueue ? 'btn-secondary' : ''}`}
          onClick={handleQueue}
          disabled={queuing || inQueue}
          title="Add to bulk apply queue"
        >
          {inQueue ? '✓ Queued' : '+ Queue'}
        </button>

        <button
          className="btn btn-sm btn-ghost"
          onClick={() => onAnalyze?.(job)}
          title="Analyze JD vs your profile"
        >
          Analyze JD
        </button>

        <button
          className="btn btn-sm btn-ghost"
          onClick={() => onCoverNote?.(job)}
          title="Generate cover note"
        >
          Cover Note
        </button>

        <button
          className="btn btn-sm btn-ghost"
          onClick={() => onResearch?.(job.company)}
          title="Company research snapshot"
        >
          Research
        </button>
      </div>
    </div>
  );
}
