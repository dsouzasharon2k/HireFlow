/**
 * JobCard.jsx
 * Displays a single job listing card with:
 * - Traffic light indicator
 * - Match score bar
 * - Matched / missing skill tags
 * - Action buttons: Save, Mark Applied, Add to Queue, Analyze JD, Cover Note, Research
 */

import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { useToast } from './ToastProvider';

const TRAFFIC = {
  green:    { emoji: '🟢', label: 'Apply Now',  cls: 'traffic-green' },
  yellow:   { emoji: '🟡', label: 'Consider',   cls: 'traffic-yellow' },
  red:      { emoji: '🔴', label: 'Skip',        cls: 'traffic-red' },
  research: { emoji: '⚪', label: 'Research',    cls: 'text-muted' },
};

const PORTAL_COLORS = {
  naukri: '#ff6524',
  linkedin: '#0077b5',
  internshala: '#00aeef',
  foundit: '#f05a28',
  telegram: '#26a5e4',
  cutshort: '#6366f1',
  indeed: '#2164f3',
  glassdoor: '#0daa4e',
  remoteok: '#ff4742',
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
function JobCard({
  job,
  onSaved,
  onApplied,
  onAnalyze,
  onResearch,
  onCoverNote,
}) {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [queuing, setQueuing] = useState(false);
  const [saved, setSaved] = useState(job.is_saved === 1);
  const [rejected, setRejected] = useState(job.application_status === 'Rejected');
  const [applied, setApplied] = useState(job.is_applied === 1 && job.application_status !== 'Rejected');
  const [inQueue, setInQueue] = useState(job.in_queue === 1);

  const traffic = TRAFFIC[job.traffic_light] || TRAFFIC.red;
  const matchedSkills = Array.isArray(job.matched_skills) ? job.matched_skills : [];
  const missingSkills = Array.isArray(job.missing_skills) ? job.missing_skills : [];

  function patchJobInCaches(patch) {
    queryClient.setQueriesData({ queryKey: ['jobs-list'] }, (old) => {
      if (!old?.jobs) return old;
      return {
        ...old,
        jobs: old.jobs.map((j) => (j.id === job.id ? { ...j, ...patch } : j)),
      };
    });
    queryClient.setQueryData(['dashboard-overview'], (old) => {
      if (!old?.recentJobs) return old;
      return {
        ...old,
        recentJobs: old.recentJobs.map((j) => (j.id === job.id ? { ...j, ...patch } : j)),
      };
    });
  }

  function patchDashboardAnalytics(patchFn) {
    queryClient.setQueryData(['dashboard-overview'], (old) => {
      if (!old?.analytics) return old;
      return { ...old, analytics: patchFn(old.analytics) };
    });
  }

  async function handleSave() {
    if (saved) return;
    setSaving(true);
    try {
      setSaved(true);
      patchJobInCaches({ is_saved: 1 });
      await api.jobs.save(job.id);
      onSaved?.();
      showToast('Job saved to tracker', 'success');
    } catch (err) {
      setSaved(false);
      patchJobInCaches({ is_saved: 0 });
      console.error(err);
      showToast(`Save failed: ${err.message}`, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleMarkApplied() {
    try {
      setApplied(true);
      setSaved(true);
      patchJobInCaches({ is_applied: 1, is_saved: 1 });
      patchDashboardAnalytics((a) => ({ ...a, totalApplied: (a.totalApplied || 0) + 1 }));
      await api.applications.create({
        jobId: job.id,
        company: job.company,
        role: job.title,
        portal: job.portal,
        url: job.url,
        status: 'Applied',
        applied_date: new Date().toISOString().slice(0, 10),
      });
      onApplied?.();
      showToast('Marked as applied', 'success');
    } catch (err) {
      setApplied(false);
      patchJobInCaches({ is_applied: 0 });
      patchDashboardAnalytics((a) => ({ ...a, totalApplied: Math.max(0, (a.totalApplied || 0) - 1) }));
      console.error(err);
      showToast(`Could not mark applied: ${err.message}`, 'error');
    }
  }

  async function handleReject() {
    if (rejected) return;
    try {
      setRejected(true);
      setApplied(false);
      setSaved(true);
      patchJobInCaches({ is_applied: 1, is_saved: 1, application_status: 'Rejected' });
      await api.jobs.reject(job.id);
      showToast('Moved to Rejected', 'success');
      queryClient.invalidateQueries({ queryKey: ['applications-overview'] });
    } catch (err) {
      setRejected(false);
      patchJobInCaches({ application_status: null });
      console.error(err);
      showToast(`Reject failed: ${err.message}`, 'error');
    }
  }

  async function handleQueue() {
    setQueuing(true);
    try {
      setInQueue(true);
      patchJobInCaches({ in_queue: 1 });
      await api.jobs.addToQueue(job.id);
      showToast('Added to queue', 'success');
    } catch (err) {
      setInQueue(false);
      patchJobInCaches({ in_queue: 0 });
      console.error(err);
      showToast(`Queue failed: ${err.message}`, 'error');
    } finally {
      setQueuing(false);
    }
  }

  return (
    <div className="card job-card" style={{ display: 'flex', flexDirection: 'column' }}>
      {/* Header row */}
      <div className="job-card__header">
        <div className="job-card__heading">
          <a
            href={job.url}
            target="_blank"
            rel="noreferrer"
            className="job-card__title clamp-2"
            title={job.title}
          >
            {job.title}
          </a>
          <div className="job-card__company truncate" title={job.company}>{job.company}</div>
        </div>
        <div className="job-card__right">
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
      {(applied || rejected || saved || inQueue) && (
        <div className="job-card__status">
          {rejected && (
            <span className="job-card__pill job-card__pill--rejected">REJECTED</span>
          )}
          {applied && (
            <span className="job-card__pill job-card__pill--applied">APPLIED</span>
          )}
          {saved && !applied && !rejected && (
            <span className="job-card__pill job-card__pill--saved">SAVED</span>
          )}
          {inQueue && (
            <span className="job-card__pill job-card__pill--queue">IN QUEUE</span>
          )}
        </div>
      )}

      {/* Meta row */}
      <div className="job-card__meta">
        {job.location && (
          <span className="job-card__meta-item job-card__meta-item--location" title={job.location}>
            📍 {job.location}
          </span>
        )}
        {job.experience_required && (
          <span className="job-card__meta-item" title={job.experience_required}>
            🎓 {job.experience_required}
          </span>
        )}
        {job.salary && (
          <span className="job-card__meta-item" title={job.salary}>
            💰 {job.salary}
          </span>
        )}
        {job.posted_date && (
          <span className="job-card__meta-item" title={job.posted_date}>
            🕐 {job.posted_date}
          </span>
        )}
        <span
          className="badge badge-portal"
          style={{ background: `${PORTAL_COLORS[job.portal] || '#6366f1'}22`, color: PORTAL_COLORS[job.portal] || 'var(--accent)' }}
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
        <div className="job-card__skills">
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
      <div className="job-card__actions">
        <div className="job-card__actions-primary">
          <a href={job.url} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm">
            View ↗
          </a>

          <button
            className={`btn btn-sm ${saved ? 'btn-secondary' : 'btn-primary'}`}
            onClick={handleSave}
            disabled={saving || saved}
            aria-label={saved ? 'Job already saved' : 'Save job'}
          >
            {saved ? '✓ Saved' : saving ? '…' : 'Save'}
          </button>

          <button
            className={`btn btn-sm ${applied ? 'btn-success' : 'btn-ghost'}`}
            onClick={handleMarkApplied}
            disabled={applied || rejected}
            aria-label={applied ? 'Already marked as applied' : rejected ? 'Already rejected' : 'Mark as applied'}
          >
            {applied ? '✓ Applied' : 'Mark Applied'}
          </button>

          <button
            className={`btn btn-sm ${rejected ? 'btn-danger' : 'btn-ghost'}`}
            onClick={handleReject}
            disabled={rejected}
            aria-label={rejected ? 'Already rejected' : 'Mark as rejected'}
          >
            {rejected ? '✓ Rejected' : 'Reject'}
          </button>

          <button
            className={`btn btn-sm btn-ghost ${inQueue ? 'btn-secondary' : ''}`}
            onClick={handleQueue}
            disabled={queuing || inQueue}
            title="Add to bulk apply queue"
            aria-label={inQueue ? 'Already in queue' : 'Add to queue'}
          >
            {inQueue ? '✓ Queued' : '+ Queue'}
          </button>
        </div>

        <div className="job-card__actions-secondary">
          <details className="job-card__more">
            <summary className="btn btn-link btn-sm" role="button" aria-label="Open more actions">
              More
            </summary>
            <div className="job-card__menu">
              <button
                className="btn btn-link btn-sm"
                onClick={() => onAnalyze?.(job)}
                title="Analyze JD vs your profile"
              >
                Analyze JD
              </button>
              <button
                className="btn btn-link btn-sm"
                onClick={() => onCoverNote?.(job)}
                title="Generate cover note"
              >
                Cover Note
              </button>
              <button
                className="btn btn-link btn-sm"
                onClick={() => onResearch?.(job.company)}
                title="Company research snapshot"
              >
                Research
              </button>
            </div>
          </details>
        </div>
      </div>
    </div>
  );
}

export default React.memo(JobCard);
