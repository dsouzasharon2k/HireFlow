/**
 * Jobs.jsx
 * Main jobs listing page with filter sidebar, job cards grid, and pagination.
 */

import React, { useMemo, useState, useEffect } from 'react';
import FilterPanel from '../components/FilterPanel';
import JobCard from '../components/JobCard';
import JDAnalyzer from '../components/JDAnalyzer';
import CompanyResearch from '../components/CompanyResearch';
import { useJobs } from '../hooks/useJobs';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import PageHeader from '../components/ui/PageHeader';
import EmptyState from '../components/ui/EmptyState';

const EMPTY_FILTERS = {
  keyword: '',
  location: '',
  minLpa: '',
  maxLpa: '',
  fresherOnly: false,
  excludeInternships: false,
  status: 'unapplied',
  grades: [],
  traffic: [],
  portals: [],
};

export default function Jobs() {
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [analyzeJob, setAnalyzeJob] = useState(null);
  const [researchCompany, setResearchCompany] = useState(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const debouncedKeyword = useDebouncedValue(filters.keyword, 280);
  const debouncedLocation = useDebouncedValue(filters.location, 280);

  const effectiveFilters = useMemo(() => ({
    ...filters,
    keyword: debouncedKeyword,
    location: debouncedLocation,
  }), [filters, debouncedKeyword, debouncedLocation]);

  useEffect(() => {
    setPage(1);
  }, [effectiveFilters]);

  const { data, isLoading } = useJobs(page, effectiveFilters);
  const jobs = data?.jobs || [];
  const total = data?.total || 0;
  const totalPages = data?.totalPages || 1;

  useEffect(() => {
    // Keep UX consistent when filters reduce available pages.
    if (page > totalPages && totalPages > 0) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  function handleFilterChange(key, value) {
    setFilters((prev) => ({ ...prev, [key]: value }));
  }

  function clearFilters() {
    setFilters(EMPTY_FILTERS);
  }

  function removeFilterChip(group, value) {
    if (group === 'keyword' || group === 'location' || group === 'status' || group === 'minLpa' || group === 'maxLpa') {
      setFilters((prev) => ({ ...prev, [group]: group === 'status' ? 'unapplied' : '' }));
      return;
    }
    if (group === 'fresherOnly' || group === 'excludeInternships') {
      setFilters((prev) => ({ ...prev, [group]: false }));
      return;
    }
    setFilters((prev) => ({ ...prev, [group]: (prev[group] || []).filter((v) => v !== value) }));
  }

  const filterChips = [
    ...(effectiveFilters.keyword ? [{ group: 'keyword', label: `Keyword: ${effectiveFilters.keyword}` }] : []),
    ...(effectiveFilters.location ? [{ group: 'location', label: `Location: ${effectiveFilters.location}` }] : []),
    ...(filters.minLpa ? [{ group: 'minLpa', label: `Min LPA: ${filters.minLpa}` }] : []),
    ...(filters.maxLpa ? [{ group: 'maxLpa', label: `Max LPA: ${filters.maxLpa}` }] : []),
    ...(filters.fresherOnly ? [{ group: 'fresherOnly', label: 'Fresher only' }] : []),
    ...(filters.excludeInternships ? [{ group: 'excludeInternships', label: 'Exclude internships' }] : []),
    ...(filters.status && filters.status !== 'unapplied'
      ? [{ group: 'status', label: `Status: ${filters.status}` }]
      : []),
    ...(filters.grades || []).map((v) => ({ group: 'grades', value: v, label: `Grade: ${v}` })),
    ...(filters.traffic || []).map((v) => ({ group: 'traffic', value: v, label: `Signal: ${v}` })),
    ...(filters.portals || []).map((v) => ({ group: 'portals', value: v, label: `Portal: ${v}` })),
  ];
  const visiblePages = (() => {
    const windowSize = 7;
    const half = Math.floor(windowSize / 2);
    let start = Math.max(1, page - half);
    let end = Math.min(totalPages, start + windowSize - 1);
    start = Math.max(1, end - windowSize + 1);
    return Array.from({ length: end - start + 1 }, (_, i) => start + i);
  })();

  return (
    <div className="page" style={{ maxWidth: 'none' }}>
      <PageHeader
        title="Jobs"
        subtitle={`${total.toLocaleString()} listings`}
        actions={(
          <button className="btn btn-ghost btn-sm mobile-only" onClick={() => setMobileFiltersOpen(true)}>
            Filters
          </button>
        )}
      />

      {filterChips.length > 0 && (
        <div className="active-filters">
          {filterChips.map((chip) => (
            <button
              key={`${chip.group}-${chip.value || chip.label}`}
              className="active-filter-chip"
              onClick={() => removeFilterChip(chip.group, chip.value)}
              title="Remove filter"
            >
              {chip.label} ×
            </button>
          ))}
          <button className="btn btn-link btn-sm" onClick={clearFilters}>Clear all</button>
        </div>
      )}

      <div className="jobs-layout">
        {/* Filter sidebar */}
        <div className="desktop-only">
          <FilterPanel
            filters={filters}
            onChange={handleFilterChange}
            onClear={clearFilters}
          />
        </div>

        {mobileFiltersOpen && (
          <>
            <div className="filter-drawer-overlay" onClick={() => setMobileFiltersOpen(false)} />
            <div className="filter-drawer" role="dialog" aria-modal="true" aria-label="Job filters">
              <FilterPanel
                filters={filters}
                onChange={handleFilterChange}
                onClear={clearFilters}
              />
              <button
                className="btn btn-primary btn-sm"
                style={{ marginTop: 12 }}
                onClick={() => setMobileFiltersOpen(false)}
              >
                Apply Filters
              </button>
            </div>
          </>
        )}

        {/* Job grid */}
        <div style={{ flex: 1, minWidth: 0 }}>
          {isLoading ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 14 }}>
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="skeleton" style={{ height: 220, borderRadius: 10 }} />
              ))}
            </div>
          ) : jobs.length === 0 ? (
            <EmptyState
              title="No jobs found"
              description="Try adjusting your filters to broaden results."
              action={<button className="btn btn-ghost btn-sm" onClick={clearFilters}>Clear filters</button>}
            />
          ) : (
            <div className="jobs-grid">
              {jobs.map((job) => (
                <JobCard
                  key={job.id}
                  job={job}
                  onAnalyze={setAnalyzeJob}
                  onResearch={setResearchCompany}
                  onCoverNote={setAnalyzeJob}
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
                aria-label="Previous page"
              >
                ←
              </button>
              {visiblePages[0] > 1 && (
                <>
                  <button className="page-btn" onClick={() => setPage(1)}>1</button>
                  {visiblePages[0] > 2 && <span style={{ color: 'var(--muted)' }}>…</span>}
                </>
              )}
              {visiblePages.map((p) => (
                <button
                  key={p}
                  className={`page-btn ${p === page ? 'current' : ''}`}
                  onClick={() => setPage(p)}
                >
                  {p}
                </button>
              ))}
              {visiblePages[visiblePages.length - 1] < totalPages && (
                <>
                  {visiblePages[visiblePages.length - 1] < totalPages - 1 && (
                    <span style={{ color: 'var(--muted)' }}>…</span>
                  )}
                  <button className="page-btn" onClick={() => setPage(totalPages)}>{totalPages}</button>
                </>
              )}
              <button
                className="page-btn"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                aria-label="Next page"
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
