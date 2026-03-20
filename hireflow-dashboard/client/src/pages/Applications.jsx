/**
 * Applications.jsx
 * Three-tab tracker page:
 *   Tab 1 — Kanban pipeline (Saved → Applied → OA → Interview → Offer → Rejected)
 *   Tab 2 — Analytics (line chart + funnel + best portals)
 *   Tab 3 — Bulk Apply Queue + CSV export
 */

import React, { useState, useEffect, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import BulkQueue from '../components/BulkQueue';
import { api } from '../api';
import { useToast } from '../components/ToastProvider';
import { useApplicationsOverview } from '../hooks/useApplicationsOverview';
import PageHeader from '../components/ui/PageHeader';

const STATUSES = ['Saved', 'Applied', 'OA', 'Interview', 'Offer', 'Rejected', 'Ghosted'];

const STATUS_COLORS = {
  Saved:     'var(--muted)',
  Applied:   'var(--accent)',
  OA:        'var(--teal)',
  Interview: 'var(--warning)',
  Offer:     'var(--success)',
  Rejected:  'var(--danger)',
  Ghosted:   '#555',
};

function KanbanView({ applications, onUpdate, showToast }) {
  const [editing, setEditing] = useState(null);
  const [editForm, setEditForm] = useState({});

  useEffect(() => {
    if (!editing) return undefined;
    function onEsc(e) {
      if (e.key === 'Escape') setEditing(null);
    }
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [editing]);

  const byStatus = {};
  for (const s of STATUSES) byStatus[s] = [];
  for (const app of applications) {
    if (byStatus[app.status]) byStatus[app.status].push(app);
  }

  async function changeStatus(app, newStatus) {
    try {
      await api.applications.update(app.id, { status: newStatus });
      onUpdate();
    } catch (err) {
      console.error(err);
    }
  }

  async function saveEdit() {
    try {
      await api.applications.update(editing.id, editForm);
      setEditing(null);
      onUpdate();
      showToast('Application updated', 'success');
    } catch (err) {
      console.error(err);
      showToast(`Update failed: ${err.message}`, 'error');
    }
  }

  async function deleteApp(id) {
    if (!confirm('Remove this application?')) return;
    try {
      await api.applications.delete(id);
      onUpdate();
      showToast('Application removed', 'success');
    } catch (err) {
      console.error(err);
      showToast(`Delete failed: ${err.message}`, 'error');
    }
  }

  return (
    <>
      <div className="kanban-board">
        {STATUSES.map((status) => (
          <div key={status} className="kanban-col">
            <div className="kanban-col-header">
              <span style={{ color: STATUS_COLORS[status] }}>{status}</span>
              <span style={{ color: 'var(--muted)', fontWeight: 400 }}>{byStatus[status].length}</span>
            </div>
            {byStatus[status].map((app) => (
              <div
                key={app.id}
                className="kanban-card"
                onClick={() => { setEditing(app); setEditForm({ status: app.status, notes: app.notes || '', applied_date: app.applied_date || '', interview_date: app.interview_date || '', offer_amount: app.offer_amount || '', resume_variant: app.resume_variant || '' }); }}
              >
                <div style={{ fontWeight: 600, fontSize: 13 }} className="truncate">{app.role}</div>
                <div style={{ fontSize: 12, color: 'var(--muted)' }}>{app.company}</div>
                {app.applied_date && (
                  <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4 }}>
                    Applied: {app.applied_date}
                  </div>
                )}
                {app.match_score > 0 && (
                  <span className={`badge ${app.grade === 'strong' ? 'badge-strong' : app.grade === 'good' ? 'badge-good' : 'badge-weak'}`} style={{ marginTop: 4 }}>
                    {app.match_score}%
                  </span>
                )}
              </div>
            ))}
          </div>
        ))}
      </div>

      {/* Edit modal */}
      {editing && (
        <div className="modal-overlay" onClick={() => setEditing(null)}>
          <div className="modal" role="dialog" aria-modal="true" aria-label="Edit application" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">{editing.role}</div>
              <button className="modal-close" onClick={() => setEditing(null)} aria-label="Close dialog">✕</button>
            </div>
            <div style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 16 }}>{editing.company}</div>

            <div className="form-group">
              <label className="form-label">Status</label>
              <select value={editForm.status} onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}>
                {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Applied Date</label>
              <input type="date" value={editForm.applied_date} onChange={(e) => setEditForm({ ...editForm, applied_date: e.target.value })} />
            </div>

            <div className="form-group">
              <label className="form-label">Interview Date</label>
              <input type="date" value={editForm.interview_date} onChange={(e) => setEditForm({ ...editForm, interview_date: e.target.value })} />
            </div>

            <div className="form-group">
              <label className="form-label">Offer Amount</label>
              <input placeholder="e.g. 6 LPA" value={editForm.offer_amount} onChange={(e) => setEditForm({ ...editForm, offer_amount: e.target.value })} />
            </div>

            <div className="form-group">
              <label className="form-label">Resume Variant Used</label>
              <input placeholder="e.g. Resume_DevOps_v2.pdf" value={editForm.resume_variant} onChange={(e) => setEditForm({ ...editForm, resume_variant: e.target.value })} />
            </div>

            <div className="form-group">
              <label className="form-label">Notes</label>
              <textarea rows={3} value={editForm.notes} onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })} />
            </div>

            <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
              <button className="btn btn-primary" onClick={saveEdit}>Save</button>
              <button className="btn btn-danger btn-sm" onClick={() => { deleteApp(editing.id); setEditing(null); }}>Delete</button>
              <button className="btn btn-ghost" onClick={() => setEditing(null)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function AnalyticsView({ analytics }) {
  if (!analytics) return <div style={{ color: 'var(--muted)', padding: 32 }}>Loading analytics…</div>;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Funnel */}
      <div className="card">
        <div style={{ fontWeight: 700, marginBottom: 14 }}>Application Funnel</div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', height: 120 }}>
          {(analytics.funnel || []).map(({ stage, count }) => {
            const maxCount = analytics.funnel?.[0]?.count || 1;
            const pct = Math.max(10, Math.round((count / maxCount) * 100));
            return (
              <div key={stage} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 600 }}>{count} ({pct}%)</div>
                <div style={{ width: '100%', height: pct + '%', background: 'var(--accent)', borderRadius: '4px 4px 0 0', minHeight: 12, opacity: 0.8 }} />
                <div style={{ fontSize: 11, color: 'var(--muted)' }}>{stage}</div>
              </div>
            );
          })}
        </div>
      </div>

      {/* By status */}
      <div className="card">
        <div style={{ fontWeight: 700, marginBottom: 14 }}>By Status</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {Object.entries(analytics.byStatus || {}).map(([status, count]) => (
            <div key={status} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 80, fontSize: 13 }}>{status}</div>
              <div style={{ flex: 1, height: 16, background: 'var(--border)', borderRadius: 8, overflow: 'hidden' }}>
                {(() => {
                  const pct = Math.round((count / (analytics.totalApplied || 1)) * 100);
                  return (
                    <div
                      style={{
                        width: `${pct}%`,
                        height: '100%',
                        background: STATUS_COLORS[status] || 'var(--accent)',
                        borderRadius: 8,
                      }}
                      title={`${pct}%`}
                    />
                  );
                })()}
              </div>
              <div style={{ width: 30, fontSize: 13, textAlign: 'right' }}>{count}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Summary cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12 }}>
        <div className="card">
          <div className="stat-value">{analytics.avgResponseRate || '0%'}</div>
          <div className="stat-label">Response Rate</div>
        </div>
        <div className="card">
          <div className="stat-value">{analytics.avgDaysToResponse ?? '—'}</div>
          <div className="stat-label">Avg Days to Response</div>
        </div>
        <div className="card">
          <div className="stat-value">{analytics.byStatus?.Offer || 0}</div>
          <div className="stat-label">Offers Received</div>
        </div>
      </div>
    </div>
  );
}

export default function Applications() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState(0);

  const { data, isLoading, isError, error } = useApplicationsOverview();

  const applications = data?.applications || [];
  const analytics = data?.analytics || null;

  const loadData = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['applications-overview'] });
  }, [queryClient]);

  useEffect(() => {
    if (isError) {
      showToast(`Failed to load tracker: ${error?.message || 'Unknown error'}`, 'error');
    }
  }, [isError, error, showToast]);

  const TABS = ['Pipeline', 'Analytics', 'Queue & Export'];

  return (
    <div className="page" style={{ maxWidth: 'none' }}>
      <PageHeader
        title="Application Tracker"
        subtitle={`${applications.length} applications tracked`}
        actions={(
          <a
            href={api.applications.exportUrl()}
            className="btn btn-ghost btn-sm"
            download
          >
            ↓ Export CSV
          </a>
        )}
      />

      <div className="tabs">
        {TABS.map((tab, i) => (
          <button
            key={tab}
            className={`tab ${activeTab === i ? 'active' : ''}`}
            onClick={() => setActiveTab(i)}
          >
            {tab}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div style={{ color: 'var(--muted)', padding: 32 }}>Loading…</div>
      ) : (
        <>
          {activeTab === 0 && (
            <KanbanView applications={applications} onUpdate={loadData} showToast={showToast} />
          )}
          {activeTab === 1 && <AnalyticsView analytics={analytics} />}
          {activeTab === 2 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <BulkQueue />
              <div className="card">
                <div style={{ fontWeight: 700, marginBottom: 10 }}>Export</div>
                <p style={{ color: 'var(--muted)', fontSize: 13, marginBottom: 12 }}>
                  Download your full application history as a CSV file.
                </p>
                <a
                  href={api.applications.exportUrl()}
                  className="btn btn-primary btn-sm"
                  download
                >
                  ↓ Download CSV
                </a>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
