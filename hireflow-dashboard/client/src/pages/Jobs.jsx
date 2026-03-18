/**
 * Jobs.jsx
 * Main jobs listing page with filter sidebar, job cards grid, and pagination.
 */

import React, { useState, useEffect, useCallback } from 'react';
import FilterPanel from '../components/FilterPanel';
import JobCard from '../components/JobCard';
import JDAnalyzer from '../components/JDAnalyzer';
import CompanyResearch from '../components/CompanyResearch';
import { api } from '../api';

const EMPTY_FILTERS = {
  keyword: '',
  location: '',
  status: 'unapplied',
  grades: [],
  traffic: [],
  portals: [],
};

export default function Jobs() {
  const [jobs, setJobs] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [loading, setLoading] = useState(true);
  const [analyzeJob, setAnalyzeJob] = useState(null);
  const [researchCompany, setResearchCompany] = useState(null);

  const loadJobs = useCallback(async () => {
    setLoading(true);
    try {
      // Build query params — multi-value filters use the first selected value
      const params = {
        page,
        limit: 20,
      };
      if (filters.keyword) params.keyword = filters.keyword;
      if (filters.location) params.location = filters.location;
      if (filters.status) params.status = filters.status;
      if (filters.grades?.length === 1) params.grade = filters.grades[0];
      if (filters.traffic?.length === 1) params.traffic = filters.traffic[0];
      if (filters.portals?.length === 1) params.portal = filters.portals[0];

      const data = await api.jobs.list(params);
      setJobs(data.jobs || []);
      setTotal(data.total || 0);
      setTotalPages(data.totalPages || 1);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [page, filters]);

  useEffect(() => {
    setPage(1);
  }, [filters]);

  useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  function handleFilterChange(key, value) {
    setFilters((prev) => ({ ...prev, [key]: value }));
  }

  function clearFilters() {
    setFilters(EMPTY_FILTERS);
  }

  return (
    <div className="page" style={{ maxWidth: 'none' }}>
      <div className="page-header">
        <div>
          <div className="page-title">Jobs</div>
          <div className="page-subtitle">{total.toLocaleString()} listings</div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 20, alignItems: 'flex-start' }}>
        {/* Filter sidebar */}
        <FilterPanel
          filters={filters}
          onChange={handleFilterChange}
          onClear={clearFilters}
        />

        {/* Job grid */}
        <div style={{ flex: 1, minWidth: 0 }}>
          {loading ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 14 }}>
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="skeleton" style={{ height: 220, borderRadius: 10 }} />
              ))}
            </div>
          ) : jobs.length === 0 ? (
            <div className="card" style={{ textAlign: 'center', padding: 48, color: 'var(--muted)' }}>
              No jobs found with current filters.
              <div style={{ marginTop: 8 }}>
                <button className="btn btn-ghost btn-sm" onClick={clearFilters}>Clear filters</button>
              </div>
            </div>
          ) : (
            <div className="jobs-grid">
              {jobs.map((job) => (
                <JobCard
                  key={job.id}
                  job={job}
                  onAnalyze={setAnalyzeJob}
                  onResearch={setResearchCompany}
                  onCoverNote={setAnalyzeJob}
                  onSaved={loadJobs}
                  onApplied={loadJobs}
                />
              ))}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="pagination">
              <button
                className="page-btn"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
              >
                ←
              </button>
              {Array.from({ length: Math.min(7, totalPages) }, (_, i) => {
                const p = i + 1;
                return (
                  <button
                    key={p}
                    className={`page-btn ${p === page ? 'current' : ''}`}
                    onClick={() => setPage(p)}
                  >
                    {p}
                  </button>
                );
              })}
              {totalPages > 7 && <span style={{ color: 'var(--muted)' }}>…</span>}
              <button
                className="page-btn"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
              >
                →
              </button>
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
