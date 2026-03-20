/**
 * CompanyResearch.jsx
 * Side panel showing cached company research snapshot.
 */

import React, { useState, useEffect } from 'react';
import { api } from '../api';

/**
 * @param {{
 *   company: string,
 *   onClose: () => void,
 * }} props
 */
export default function CompanyResearch({ company, onClose }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      try {
        const res = await api.research.company(company, controller.signal);
        setData(res);
      } catch (err) {
        if (err?.name === 'AbortError') return;
        setError(err.message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();
    return () => controller.abort();
  }, [company]);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 480 }}>
        <div className="modal-header">
          <div className="modal-title">🏢 {company}</div>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>

        {loading && <div style={{ color: 'var(--muted)', textAlign: 'center', padding: 24 }}>Fetching snapshot…</div>}
        {error && <div style={{ color: 'var(--danger)' }}>{error}</div>}

        {data && !loading && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

            {/* Rating */}
            {data.glassdoor_rating && (
              <div className="card">
                <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 700, marginBottom: 6 }}>GLASSDOOR</div>
                <div style={{ fontSize: 28, fontWeight: 700, color: data.glassdoor_rating >= 4 ? 'var(--success)' : data.glassdoor_rating >= 3 ? 'var(--warning)' : 'var(--danger)' }}>
                  {data.glassdoor_rating} ★
                </div>
                {data.glassdoor_reviews && (
                  <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                    {data.glassdoor_reviews.toLocaleString()} reviews
                  </div>
                )}
              </div>
            )}

            {/* Tech stack from job listings */}
            {data.tech_stack?.length > 0 && (
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)', marginBottom: 6 }}>
                  TECH STACK (from job listings)
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                  {data.tech_stack.map((t) => (
                    <span key={t} className="tag tag-blue">{t}</span>
                  ))}
                </div>
              </div>
            )}

            {/* Recent news */}
            {data.recent_news?.length > 0 && (
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)', marginBottom: 6 }}>
                  RECENT NEWS
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {data.recent_news.map((n, i) => (
                    <a
                      key={i}
                      href={n.url}
                      target="_blank"
                      rel="noreferrer"
                      style={{ fontSize: 13, color: 'var(--text)', textDecoration: 'none', borderBottom: '1px solid var(--border)', paddingBottom: 6 }}
                    >
                      {n.title}
                      <span style={{ fontSize: 11, color: 'var(--accent)', marginLeft: 6 }}>↗</span>
                    </a>
                  ))}
                </div>
              </div>
            )}

            {!data.glassdoor_rating && !data.tech_stack?.length && !data.recent_news?.length && (
              <div style={{ color: 'var(--muted)', fontSize: 13, textAlign: 'center', padding: 16 }}>
                No public data found for this company yet.
              </div>
            )}

            {data.cached && (
              <div style={{ fontSize: 11, color: 'var(--muted)', textAlign: 'right' }}>
                Cached — fetched previously
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
