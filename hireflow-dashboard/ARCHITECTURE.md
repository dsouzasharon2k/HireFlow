# HireFlow Architecture Notes

This document is intentionally short and practical for junior developers.

## Data flow (client)

- API helpers live in `client/src/api.js`.
- Server-state is managed by React Query.
- Page-level query hooks live in `client/src/hooks/`:
  - `useDashboard`
  - `useJobs`
  - `useApplicationsOverview`
- UI components should prefer receiving ready-to-render data via props.

## Why this structure

- React Query provides caching, request de-duplication, retries, and cancellation.
- Hooks keep business/data logic out of visual components.
- Components stay easier to reason about and test.

## Jobs filtering pipeline

1. User changes filters in `Jobs.jsx`.
2. Search text fields are debounced (`useDebouncedValue`) to avoid firing a request per keystroke.
3. `useJobs` builds query params and calls `/api/jobs`.
4. Server validates/sanitizes filters in `server/routes/jobsQuery.js`.
5. SQL is built using validated filters only.

## Dedupe strategy

- Jobs are grouped by `company_title_key` (`company::title`, lowercased/trimmed).
- This is precomputed when inserting scraper results.
- Query-time grouping then uses a simple indexed key instead of repeated string functions.

## Transactions

- Multi-step writes use `db.transaction(...)` from `server/database/db.js`.
- This keeps related updates consistent (all-or-nothing).

## Performance guardrails

- Core filter/sort columns are indexed in `server/database/schema.sql`.
- API timings are logged in `server/index.js` for visibility into slow routes.

