/**
 * Dashboard.jsx
 * Overview page: stats row, recent strong-match jobs,
 * skill gap chart, fetch status, and daily digest banner.
 */

import React, { useEffect, useState, useCallback } from 'react';
import StatsBar from '../components/StatsBar';
import SkillGapChart from '../components/SkillGapChart';
import DailyChecklist from '../components/DailyChecklist';
import JobCard from '../components/JobCard';
import JDAnalyzer from '../components/JDAnalyzer';
import CompanyResearch from '../components/CompanyResearch';
import { api } from '../api';

export default function Dashboard() {
  const [analytics, setAnalytics] = useState(null);
  const [fetchStatus, setFetchStatus] = useState(null);
  const [recentJobs, setRecentJobs] = useState([]);
  const [profile, setProfile] = useState(null);
  const [fetching, setFetching] = useState(false);
  const [analyzeJob, setAnalyzeJob] = useState(null);
  const [researchCompany, setResearchCompany] = useState(null);
  const [followUps, setFollowUps] = useState([]);

  const loadData = useCallback(async () => {
    try {
      const [analyticsData, statusData, jobsData, profileData, fuData] = await Promise.all([
        api.analytics.get(),
        api.fetch.status(),
        api.jobs.list({ grade: 'strong', limit: 6 }),
        api.profile.get(),
        api.applications.followups(),
      ]);
      setAnalytics(analyticsData);
      setFetchStatus(statusData);
      setRecentJobs(jobsData.jobs || []);
      setProfile(profileData);
      setFollowUps(fuData || []);
    } catch (err) {
      console.error('Dashboard load error', err);
    }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  async function handleFetchNow() {
    setFetching(true);
    try {
      await api.fetch.now();
      // Scrape runs in background and can take 2–4 minutes. Poll until it finishes
      // so "Last fetched" updates when done instead of showing the previous time.
      const pollUntilDone = async () => {
        try {
          const maxPolls = 60; // 5 min max
          for (let i = 0; i < maxPolls; i++) {
            await new Promise((r) => setTimeout(r, 5000));
            await loadData();
            const status = await api.fetch.status().catch(() => ({}));
            if (!status.fetchInProgress) {
              await loadData();
              break;
            }
          }
        } finally {
          setFetching(false);
        }
      };
      pollUntilDone();
    } catch (err) {
      console.error(err);
      setFetching(false);
    }
  }

  const stats = analytics
    ? [
        {
          label: 'Total Jobs',
          value: analytics.totalJobsFetched,
          color: 'var(--text)',
          icon: '📊',
        },
        {
          label: 'Strong Matches',
          value: analytics.strongMatchesCount ?? '—',
          color: 'var(--success)',
          icon: '🟢',
          delta:
            analytics.totalJobsFetched > 0 && analytics.strongMatchesCount != null
              ? `${Math.round(
                  (analytics.strongMatchesCount / analytics.totalJobsFetched) * 100
                )}% of all jobs`
              : undefined,
        },
        {
          label: 'Applied',
          value: analytics.totalApplied,
          color: 'var(--accent)',
          icon: '✉️',
          delta:
            analytics.totalJobsFetched > 0 && analytics.totalApplied > 0
              ? `${Math.round(
                  (analytics.totalApplied / analytics.totalJobsFetched) * 100
                )}% of jobs`
              : undefined,
        },
        {
          label: 'Interviews',
          value: analytics.byStatus?.Interview || 0,
          color: 'var(--teal)',
          icon: '🎯',
        },
        {
          label: 'Response Rate',
          value: analytics.avgResponseRate || '0%',
          color: 'var(--warning)',
          icon: '📈',
          delta:
            analytics.avgDaysToResponse != null
              ? `Avg ${analytics.avgDaysToResponse} days to response`
              : undefined,
        },
      ]
    : [];

  // "Last fetched" = most recent fetch time across all portals (end of last full run)
  const latestFetchedAt = fetchStatus?.latest?.length
    ? fetchStatus.latest.reduce((max, row) => {
        const t = new Date(row.fetched_at).getTime();
        return t > max ? t : max;
      }, 0)
    : null;
  const timeSince = latestFetchedAt
    ? (() => {
        const diff = Date.now() - latestFetchedAt;
        const h = Math.floor(diff / 3600000);
        const m = Math.floor((diff % 3600000) / 60000);
        return h > 0 ? `${h}h ${m}m ago` : `${m}m ago`;
      })()
    : 'Never';

  return (
    <div className="page">
      {/* Follow-up banner */}
      {followUps.length > 0 && (
        <div
          className="card"
          style={{ marginBottom: 20, borderColor: 'var(--warning)', background: 'rgba(245,158,11,0.08)', display: 'flex', alignItems: 'center', gap: 12 }}
        >
          <span style={{ fontSize: 18 }}>🔔</span>
          <div style={{ flex: 1 }}>
            <strong>{followUps.length} application{followUps.length > 1 ? 's' : ''} need follow-up</strong>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>
              {followUps.map((f) => `${f.company} — ${f.role}`).slice(0, 3).join(' · ')}
            </div>
          </div>
          <a href="/applications" className="btn btn-ghost btn-sm">View</a>
        </div>
      )}

      <div className="page-header">
        <div>
          <div className="page-title">Dashboard</div>
          <div className="page-subtitle">Your job hunt at a glance</div>
        </div>
      </div>

      {/* Stats */}
      <StatsBar stats={stats} />

      {/* Fetch status row */}
      <div className="card" style={{ marginBottom: 24, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <span style={{ color: 'var(--text)', fontWeight: 600 }}>Last fetched: </span>
          <span style={{ color: 'var(--muted)' }}>{timeSince}</span>
          {fetchStatus?.latest && (
            <span style={{ color: 'var(--muted)', fontSize: 12, marginLeft: 8 }}>
              ({fetchStatus.latest.filter((l) => l.status === 'success').length} / {fetchStatus.latest.length} portals OK)
            </span>
          )}
        </div>
        <button
          className="btn btn-primary btn-sm"
          onClick={handleFetchNow}
          disabled={fetching}
        >
          {fetching ? 'Fetching…' : '⟳ Fetch Now'}
        </button>
      </div>

      {/* Per-portal status */}
      {fetchStatus?.latest?.length > 0 && (
        <div className="dashboard-status-grid">
          {fetchStatus.latest.map((l) => (
            <div key={l.portal} className="card portal-status-card">
              <span className="portal-status-card__icon" aria-hidden="true">
                {l.status === 'success' ? '✅' : '❌'}
              </span>
              <div className="portal-status-card__body">
                <div className="portal-status-card__name truncate" title={l.portal}>
                  {l.portal}
                </div>
                <div className="portal-status-card__meta">
                  {l.jobs_found} found, {l.jobs_new} new
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Daily checklist */}
      <DailyChecklist />

      {/* Two-column: recent jobs + skill gap */}
      <div className="dashboard-grid">
        <div>
          <div className="dashboard-section-title">🟢 Top Strong Matches</div>
          {recentJobs.length === 0 ? (
            <div className="card" style={{ textAlign: 'center', color: 'var(--muted)', padding: 32 }}>
              No jobs yet — click "Fetch Now" to start.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {recentJobs.map((job) => (
                <JobCard
                  key={job.id}
                  job={job}
                  onAnalyze={setAnalyzeJob}
                  onResearch={setResearchCompany}
                  onCoverNote={setAnalyzeJob}
                  onSaved={loadData}
                  onApplied={loadData}
                />
              ))}
              <a href="/jobs" className="btn btn-ghost btn-sm" style={{ textAlign: 'center', marginTop: 4 }}>
                View all jobs →
              </a>
            </div>
          )}
        </div>

        {/* Skill gap chart */}
        <div>
          <div className="dashboard-section-title">Skill Gap</div>
          <SkillGapChart
            topSkills={analytics?.topSkillsInDemand || []}
            profileSkills={profile?.skills || []}
          />
          {analytics?.skillsYouAreMissing?.length > 0 && (
            <div className="card" style={{ marginTop: 12, borderColor: 'var(--danger)', background: 'rgba(239,68,68,0.06)' }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--danger)', marginBottom: 6 }}>
                Add these to improve your matches:
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                {analytics.skillsYouAreMissing.slice(0, 6).map(({ skill }) => (
                  <span key={skill} className="tag tag-red">{skill}</span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modals */}
      {analyzeJob && (
        <JDAnalyzer job={analyzeJob} onClose={() => setAnalyzeJob(null)} />
      )}
      {researchCompany && (
        <CompanyResearch company={researchCompany} onClose={() => setResearchCompany(null)} />
      )}
    </div>
  );
}
