# HireFlow Dashboard

Local job hunt dashboard — fetches fresher jobs from multiple sources (Telegram + job portals), scores them against your profile, and tracks applications.

## Quick start

```bash
npm install
npm run build
npm start
```

Open http://localhost:3000

Dev mode (hot reload): `npm run dev` — Express on :3000, Vite on :5173.

**Note:** Frontend changes hot-reload, but **backend changes (routes/scrapers) require restarting** `npm run dev`.

---

## API reference

Base URL: `http://localhost:3000/api`

### Jobs

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/jobs` | List jobs. Query: `portal`, `grade`, `traffic`, `status`, `keyword`, `location`, `page`, `limit` |
| GET | `/jobs/:id` | Single job with full description |
| POST | `/jobs/:id/save` | Save job to applications (status=Saved) |
| POST | `/jobs/:id/queue` | Add job to bulk-apply queue |
| POST | `/jobs/:id/analyze` | JD analyzer. Body: `{ jdText?: string }` |
| POST | `/jobs/:id/queue` | Add to bulk queue |

### Applications

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/applications` | List. Query: `status`, `portal`, `dateFrom`, `dateTo` |
| GET | `/applications/followups` | Applications due for follow-up |
| GET | `/applications/queue` | Bulk-apply queue (pending) |
| PUT | `/applications/queue/:id` | Update queue item. Body: `{ status: 'done' \| 'skipped' \| 'pending' }` |
| DELETE | `/applications/queue` | Clear done/skipped queue items |
| GET | `/applications/export` | Download CSV of all applications |
| POST | `/applications` | Create. Body: `jobId?, company, role, portal, url, status, notes, applied_date, resume_variant, cover_note` |
| PUT | `/applications/:id` | Update status, notes, dates |
| DELETE | `/applications/:id` | Delete application |

### Profile

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/profile` | Get profile |
| PUT | `/profile` | Update. Body: partial profile (name, email, skills, target_roles, preferred_locations, etc.) |

### Analytics

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/analytics` | Aggregated stats: totalJobsFetched, totalApplied, byStatus, byPortal, topSkillsInDemand, skillsYouAreMissing, avgResponseRate, lastFetchTime, jobsByDay, funnel, todayDigest |

### Fetch

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/fetch/now` | Trigger immediate scrape from all portals |
| GET | `/fetch/status` | Last fetch log entries. Returns `{ logs, latest }` |

---

## UI notes

- **Dark/Light mode**: toggle in the sidebar footer (persisted in `localStorage` as `hireflow_theme`).
- **Telegram “blob” posts**: older scraped Telegram posts may contain long message bodies in `title/location/company`. The API sanitizes these for display, and new Telegram scrapes are parsed with strict field caps.

### Research

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/research/:company` | Company snapshot (cached). URL-encode company name. |

### Cover note

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/cover/generate` | Generate cover note. Body: `{ jobId, jdText? }`. Uses Claude if API key set, else template. |

### Health

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/health` | `{ status: 'ok', timestamp }` |

---

## Environment

- Database: `~/hireflow/hireflow.db` (SQLite, created automatically)
- Logs: `~/hireflow/hireflow.log`
- Port: `3000` (override with `PORT`)

## License

MIT
