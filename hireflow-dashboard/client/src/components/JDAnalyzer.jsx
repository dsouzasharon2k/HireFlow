/**
 * JDAnalyzer.jsx
 * Modal that compares a job description against the user's profile.
 * Shows matched skills, missing skills (with frequency), resume recommendation, and cover note.
 */

import React, { useState } from 'react';
import { api } from '../api';

/**
 * @param {{
 *   job: Object,
 *   onClose: () => void,
 * }} props
 */
export default function JDAnalyzer({ job, onClose }) {
  const [jdText, setJdText] = useState(job.description || '');
  const [result, setResult] = useState(null);
  const [coverNote, setCoverNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [coverLoading, setCoverLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleAnalyze() {
    if (!jdText.trim()) {
      setError('Paste the job description to analyze.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const data = await api.jobs.analyze(job.id, jdText);
      setResult(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleCoverNote() {
    setCoverLoading(true);
    try {
      const data = await api.cover.generate(job.id, jdText);
      setCoverNote(data.note);
    } catch (err) {
      setCoverNote('Failed to generate cover note.');
    } finally {
      setCoverLoading(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 640 }}>
        <div className="modal-header">
          <div>
            <div className="modal-title">JD Analyzer</div>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
              {job.title} @ {job.company}
            </div>
          </div>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>

        {/* JD Text Area */}
        <div className="form-group">
          <label className="form-label">Job Description</label>
          <textarea
            rows={6}
            placeholder="Paste the full JD here, or use the stored description…"
            value={jdText}
            onChange={(e) => setJdText(e.target.value)}
            style={{ resize: 'vertical', fontFamily: 'inherit', fontSize: 12 }}
          />
        </div>

        {error && <div style={{ color: 'var(--danger)', fontSize: 12, marginBottom: 10 }}>{error}</div>}

        <button className="btn btn-primary" onClick={handleAnalyze} disabled={loading}>
          {loading ? 'Analyzing…' : 'Analyze JD'}
        </button>

        {/* Results */}
        {result && (
          <div style={{ marginTop: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>

            {/* Recommended resume */}
            {result.recommendedVariant && (
              <div className="card" style={{ background: 'rgba(20,184,166,0.08)', borderColor: 'var(--teal)' }}>
                <div style={{ fontSize: 12, color: 'var(--teal)', fontWeight: 700 }}>SEND THIS RESUME</div>
                <div style={{ marginTop: 4 }}>
                  📄 {result.recommendedVariant.name || result.recommendedVariant}
                </div>
              </div>
            )}

            {/* Matched skills */}
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--success)', marginBottom: 6 }}>
                ✓ SKILLS YOU HAVE ({result.matchedSkills?.length || 0})
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                {result.matchedSkills?.map((s) => (
                  <span key={s} className="tag tag-green">{s}</span>
                ))}
                {(!result.matchedSkills || result.matchedSkills.length === 0) && (
                  <span style={{ color: 'var(--muted)', fontSize: 12 }}>None detected</span>
                )}
              </div>
            </div>

            {/* Missing skills */}
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--danger)', marginBottom: 6 }}>
                ✗ SKILLS MENTIONED IN JD YOU LACK ({result.missingSkills?.length || 0})
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                {result.missingSkills?.map((s) => (
                  <span key={s} className="tag tag-red">{s}</span>
                ))}
                {(!result.missingSkills || result.missingSkills.length === 0) && (
                  <span style={{ color: 'var(--success)', fontSize: 12 }}>None — strong match!</span>
                )}
              </div>
            </div>

            {/* Suggestion */}
            {result.suggestion && (
              <div className="card" style={{ background: 'rgba(99,102,241,0.08)', borderColor: 'var(--accent)' }}>
                <div style={{ fontSize: 12, color: 'var(--accent)', fontWeight: 700, marginBottom: 4 }}>
                  💡 RESUME TIP
                </div>
                <div style={{ fontSize: 13 }}>{result.suggestion}</div>
              </div>
            )}

            {/* Cover note section */}
            <div>
              <button
                className="btn btn-ghost btn-sm"
                onClick={handleCoverNote}
                disabled={coverLoading}
                style={{ marginBottom: 8 }}
              >
                {coverLoading ? 'Generating…' : '✍ Generate Cover Note'}
              </button>
              {coverNote && (
                <div className="card" style={{ marginTop: 8 }}>
                  <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 700, marginBottom: 6 }}>COVER NOTE</div>
                  <textarea
                    rows={4}
                    value={coverNote}
                    onChange={(e) => setCoverNote(e.target.value)}
                    style={{ resize: 'vertical', fontSize: 13 }}
                  />
                  <button
                    className="btn btn-ghost btn-sm"
                    style={{ marginTop: 6 }}
                    onClick={() => navigator.clipboard.writeText(coverNote)}
                  >
                    Copy
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
