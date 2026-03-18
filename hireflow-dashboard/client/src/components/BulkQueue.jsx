/**
 * BulkQueue.jsx
 * Bulk apply queue panel — shows pending jobs, lets user start an apply session.
 */

import React, { useState, useEffect } from 'react';
import { api } from '../api';

export default function BulkQueue() {
  const [queue, setQueue] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sessionIdx, setSessionIdx] = useState(null); // index of current job in session

  async function loadQueue() {
    try {
      const data = await api.applications.queue();
      setQueue(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadQueue(); }, []);

  async function markDone(item) {
    await api.applications.updateQueue(item.id, 'done');
    // Mark as applied in applications table
    await api.applications.create({
      jobId: item.job_id,
      company: item.company,
      role: item.title,
      portal: item.portal,
      url: item.url,
      status: 'Applied',
      applied_date: new Date().toISOString().slice(0, 10),
    }).catch(() => {});
    loadQueue();
    if (sessionIdx !== null && sessionIdx < queue.length - 1) {
      setSessionIdx(sessionIdx + 1);
    } else {
      setSessionIdx(null);
    }
  }

  async function markSkipped(item) {
    await api.applications.updateQueue(item.id, 'skipped');
    loadQueue();
    if (sessionIdx !== null && sessionIdx < queue.length - 1) {
      setSessionIdx(sessionIdx + 1);
    } else {
      setSessionIdx(null);
    }
  }

  async function clearDone() {
    await api.applications.clearQueue();
    loadQueue();
  }

  if (loading) return <div style={{ color: 'var(--muted)', padding: 16 }}>Loading queue…</div>;

  if (queue.length === 0) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: 32, color: 'var(--muted)' }}>
        Queue is empty.<br />
        <span style={{ fontSize: 12 }}>Click "+ Queue" on any job card to add it here.</span>
      </div>
    );
  }

  const currentJob = sessionIdx !== null ? queue[sessionIdx] : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Session active */}
      {currentJob && (
        <div className="card" style={{ borderColor: 'var(--accent)', background: 'rgba(99,102,241,0.06)' }}>
          <div style={{ fontSize: 12, color: 'var(--accent)', fontWeight: 700, marginBottom: 8 }}>
            NOW APPLYING — {sessionIdx + 1} of {queue.length}
          </div>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>{currentJob.title}</div>
          <div style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 10 }}>{currentJob.company}</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <a
              href={currentJob.url}
              target="_blank"
              rel="noreferrer"
              className="btn btn-primary btn-sm"
              onClick={() => {}}
            >
              Open Job ↗
            </a>
            <button className="btn btn-success btn-sm" onClick={() => markDone(currentJob)}>
              ✓ Applied — Next
            </button>
            <button className="btn btn-ghost btn-sm" onClick={() => markSkipped(currentJob)}>
              Skip
            </button>
          </div>
        </div>
      )}

      {/* Queue list */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <span style={{ fontWeight: 700, fontSize: 14 }}>
            Apply Queue ({queue.length} jobs)
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            {sessionIdx === null && (
              <button className="btn btn-primary btn-sm" onClick={() => setSessionIdx(0)}>
                ▶ Start Session
              </button>
            )}
            <button className="btn btn-ghost btn-sm" onClick={clearDone}>
              Clear Done
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {queue.map((item, idx) => (
            <div
              key={item.id}
              className="card"
              style={{
                borderColor: idx === sessionIdx ? 'var(--accent)' : 'var(--border)',
                background: idx === sessionIdx ? 'rgba(99,102,241,0.05)' : 'var(--bg2)',
                padding: 10,
                display: 'flex',
                alignItems: 'center',
                gap: 10,
              }}
            >
              <span style={{ color: 'var(--muted)', fontSize: 12, width: 20, flexShrink: 0 }}>
                {idx + 1}
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 13 }} className="truncate">
                  {item.title}
                </div>
                <div style={{ fontSize: 12, color: 'var(--muted)' }}>{item.company}</div>
              </div>
              <span className={`badge ${item.grade === 'strong' ? 'badge-strong' : item.grade === 'good' ? 'badge-good' : 'badge-weak'}`}>
                {item.match_score}%
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
