# HireFlow Dashboard

HireFlow is a local-first job hunt platform for freshers that:
- fetches jobs from multiple portals + Telegram
- scores each listing against your profile
- tracks applications, follow-ups, and pipeline movement
- supports secure local usage with optional API auth and encrypted secret storage

Tech stack: `React + Vite`, `Express`, `SQLite`.

## Can I put this on my resume?

Yes. This project now demonstrates production-minded engineering work, not just CRUD:
- server-state architecture with React Query (cache, dedupe, retries, cancellation)
- optimized fetch flow (polling/backoff + duplicate-trigger guard)
- robust query filtering pipeline with validation + test coverage
- security hardening (Helmet, CORS allowlist, rate limits, auth gate, encrypted key storage)
- diagnostics and maintenance tooling (`/api/system/diagnostics`, `/api/system/cleanup`)

You can also let others use it, especially for local/private setups.

## Quick Start

### 1) Install and run

```bash
npm install
npm run build
npm start
```

Open [http://localhost:3000](http://localhost:3000)

### 2) Development mode

```bash
npm run dev
```

- Express API runs on `:3000`
- Vite client runs on `:5173`

## Scripts

- `npm run dev` - run API + frontend together in development
- `npm run build` - build production frontend bundle
- `npm start` - start production server
- `npm test` - run server unit tests (`node:test`)

## Application Features

- Multi-portal job ingestion with scraper health tracking and auto-skip for failing portals
- Smart matching (traffic light + match score + missing skills)
- Job actions: Save, Apply, Queue, Reject
- Advanced filtering:
  - keyword/location
  - status/portal/grade/traffic
  - salary range (`minLpa`, `maxLpa`)
  - fresher-only and exclude-internships controls
- Application tracker:
  - Kanban pipeline
  - analytics funnel
  - bulk queue and CSV export
- Security and operations panel in Settings:
  - secure setup checklist
  - diagnostics snapshot
  - 30-day cleanup action

## Architecture

### High-Level

- `client/` - React UI and hooks
- `server/` - Express API, scheduler, scrapers, and business logic
- `server/database/` - SQLite schema and migrations/bootstrap
- `server/tests/` - unit tests for core query/filter behavior

### Client Design

- Central API abstraction in `client/src/api.js` with normalized `ApiError`
- Query hooks in `client/src/hooks/`:
  - `useDashboard`
  - `useJobs`
  - `useApplicationsOverview`
  - `useDebouncedValue`
- UI primitives for consistency (`PageHeader`, `EmptyState`)
- Optimistic updates for key job actions to keep UI responsive

### Server Design

- Route-level concerns separated by domain (`jobs`, `applications`, `profile`, `fetch`, `system`)
- Filter parsing and SQL generation split in `server/routes/jobsQuery.js`
- Multi-step write safety via `db.transaction(...)`
- Dedup strategy based on precomputed indexed `company_title_key`
- Background scheduler with overlap protection (`fetchInProgress`)

### Security Design

- `helmet` HTTP hardening
- CORS allowlist through `ALLOWED_ORIGINS`
- route-level rate limits (`strictLimiter`, `mediumLimiter`)
- optional auth gate using `APP_PASSWORD`
- encrypted secret-at-rest flow for Claude key (`AES-256-GCM`)
- centralized error handler to avoid leaking internals

See `ARCHITECTURE.md` for practical internals, `METRICS_DICTIONARY.md` for KPI definitions, and `PRIVACY_AND_RETENTION.md` for retention/privacy notes.

## API Reference

Base URL: `http://localhost:3000/api`

### Jobs

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/jobs` | List jobs with filters (`portal`, `grade`, `traffic`, `status`, `keyword`, `location`, `minLpa`, `maxLpa`, `fresherOnly`, `excludeInternships`, `page`, `limit`) |
| GET | `/jobs/:id` | Get single job |
| POST | `/jobs/:id/save` | Save job to applications |
| POST | `/jobs/:id/queue` | Add job to bulk queue |
| POST | `/jobs/:id/reject` | Mark as rejected |
| POST | `/jobs/:id/analyze` | Analyze JD. Body: `{ jdText?: string }` |

### Applications

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/applications` | List applications |
| GET | `/applications/followups` | Get due follow-ups |
| GET | `/applications/queue` | Get bulk queue |
| PUT | `/applications/queue/:id` | Update queue item |
| DELETE | `/applications/queue` | Clear processed queue items |
| GET | `/applications/export` | Export CSV |
| POST | `/applications` | Create application |
| PUT | `/applications/:id` | Update application |
| DELETE | `/applications/:id` | Delete application |

### Profile

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/profile` | Get profile |
| PUT | `/profile` | Update profile and settings |

### Analytics / Fetch / System

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/analytics` | Aggregated analytics metrics |
| POST | `/fetch/now` | Trigger scrape run |
| GET | `/fetch/status` | Latest fetch status + in-progress flag |
| GET | `/system/diagnostics` | Runtime, security, and portal health diagnostics |
| POST | `/system/cleanup` | Cleanup old cache/fetch logs |

### Other

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/research/:company` | Company research snapshot |
| POST | `/cover/generate` | Cover note generation |
| GET | `/health` | Service health ping |

## Environment Variables

- `PORT` - server port (default `3000`)
- `ALLOWED_ORIGINS` - comma-separated CORS allowlist
- `APP_PASSWORD` - enable header-based API auth (`x-app-password` or Bearer token)
- `HIREFLOW_SECRET` - optional explicit encryption secret

Local files:
- Database: `~/hireflow/hireflow.db`
- Logs: `~/hireflow/hireflow.log`

## Contributing

Contributions are welcome. Use this lightweight flow:

1. Fork or branch from `main`
2. Install dependencies: `npm install`
3. Run dev server: `npm run dev`
4. Make focused changes with clear commit messages
5. Run checks before PR:
   - `npm test`
   - `npm run build`
6. Open a PR describing:
   - problem solved
   - approach taken
   - screenshots (if UI)
   - test evidence

### Contribution Guidelines

- Keep UI components mostly presentational; move data logic into hooks/services
- Reuse existing API/helper patterns in `client/src/api.js`
- Prefer additive changes over broad rewrites unless discussed first
- Add/extend tests when touching query or filtering behavior
- Preserve local-first privacy defaults

## Future Scope

Planned next-level improvements:
- full TypeScript migration (client + server contracts)
- feature-folder refactor for larger team scaling
- integration and E2E test suite for critical user flows
- stronger auth/session model for internet-exposed deployments
- deeper accessibility audit and remediation
- production observability stack (metrics, tracing, alerts)

## Resume / Interview Talking Points

If you showcase this project in interviews, focus on:
- architecture choices and trade-offs (why React Query + query hooks)
- data consistency (transactions, dedupe key strategy)
- performance improvements (debounce, optimistic UI, indexed filters)
- security hardening (headers, rate limits, auth gate, encryption-at-rest)
- operational readiness (diagnostics + cleanup + structured docs/tests)

## License

MIT
