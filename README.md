# HireFlow — Local Job Hunt System for Indian Freshers

100% local. Zero cloud. Zero cost. Zero accounts.  
All data stays in `~/hireflow/hireflow.db` on your machine.

---

## What Is HireFlow

Two parts that work together:

| Part | What it does |
|---|---|
| **Part B — Dashboard** | Auto-fetches fresher jobs from multiple sources (Telegram channels, Internshala, Naukri, LinkedIn, Foundit, Indeed India, Glassdoor, RemoteOK). Scores every job against your profile. Full analytics. Runs at `localhost:3000` (API) and `localhost:5173` (dev UI). |
| **Part A — Extension** | Scores jobs while you browse. Autofills application forms. Syncs tracker with the dashboard. |

---

## Quick Start

### Part B — Dashboard

```bash
cd hireflow-dashboard
npm install
npm run build       # builds React frontend once
npm start           # starts server at http://localhost:3000
```

For development (hot reload):
```bash
npm run dev         # starts Express on :3000 + Vite dev server on :5173
```

Then open:
- UI (dev): `http://localhost:5173`
- API/server: `http://localhost:3000`

**Note (important):** Vite hot-reloads the frontend, but **backend route/scraper changes require restarting** `npm run dev`.

First run:
1. Go to **Profile** → add your skills, target roles, preferred cities
2. Go to **Dashboard** → click **Fetch Now** to pull jobs immediately
3. Go to **Jobs** → filter by 🟢 traffic light to see best matches
4. Go to **Applications** → track everything in the Kanban board

### Part A — Chrome Extension

1. Open Chrome → `chrome://extensions`
2. Enable **Developer Mode** (top right toggle)
3. Click **Load Unpacked**
4. Select the `hireflow-extension/` folder
5. The ⚡ icon appears in your toolbar

---

## How Scoring Works

Every job is scored 0–100 against your profile:

```
base score = (skills you have that the job requires / total job skills) × 100

bonuses:
  +15  if experience required = 'Fresher' or '0-1 year'
  +10  if experience required = '0-2 years'
  +10  if job location matches your preferred locations
  +5   if job title matches any of your target roles
  +5   if job was posted in the last 3 days

cap at 100
```

Grade:
- **Strong** = 80+
- **Good** = 50–79
- **Weak** = below 50

Traffic Light (respects your skip rules):
- 🟢 Apply Now — strong match, passes all your rules
- 🟡 Consider — good match with minor gaps
- 🔴 Skip — weak match or hard rule violation (e.g., requires 3+ years)

---

## Portals Covered

| Portal | Method | Notes |
|---|---|---|
| Telegram | HTTP (t.me web preview) | Scrapes selected channels (see `hireflow-dashboard/server/scrapers/telegram.js`) |
| Internshala | HTTP/API | Keyword search, entry-level focus |
| Naukri | Puppeteer | JS-rendered search results |
| LinkedIn | Puppeteer | Public job search, entry-level filter |
| Foundit | Puppeteer | JS-rendered SPA |
| Indeed India | Puppeteer | in.indeed.com, entry-level filter |
| Glassdoor | Puppeteer | glassdoor.co.in, entry-level searches |
| RemoteOK | HTTP/API | Lightweight API fetch |
| Cutshort | (disabled) | Login wall for listings |

---

## Productivity Features

| Feature | How to use |
|---|---|
| **JD Analyzer** | Click "Analyze JD" on any job card. Paste JD text. See matched/missing skills, resume tip, cover note. |
| **Cover Note Generator** | Click "Cover Note" or inside the Analyzer. Uses Claude if you have an API key, otherwise gives a fill-in template. |
| **Traffic Light** | Automatically on every job card. Set your skip rules in Settings. |
| **Follow-up Reminders** | Mark a job as "Applied". Get notified at +3, +7, +14 days if no response. |
| **Bulk Apply Queue** | Click "+ Queue" on multiple jobs. Go to Tracker → Queue & Export → Start Session. |
| **Company Research** | Click "Research" on any job card. See Glassdoor rating, tech stack from job listings, recent news. |
| **Daily Digest** | Every morning at 9 AM — desktop notification with top 3 matches + pipeline status. |
| **Dark/Light Mode** | Toggle in the sidebar footer. Saved locally in `localStorage` (`hireflow_theme`). |

---

## Fixing Broken Scrapers

Job portals update their HTML regularly. When a scraper stops returning jobs:

1. Open Chrome DevTools on the portal's job search page
2. Find the new CSS selectors for job cards (right-click → Inspect)
3. Update the selectors in `hireflow-dashboard/server/scrapers/[portal].js`
4. Test by calling `POST http://localhost:3000/api/fetch/now`

Each scraper is isolated in its own file — fixing one never breaks the others.

If a portal shows **✅ but 0 jobs**, check the server logs. Failures should be recorded as **❌** in Dashboard fetch status.

---

## How to Add a New Portal Scraper

1. Create `hireflow-dashboard/server/scrapers/myportal.js`:

```javascript
'use strict';
const axios = require('axios');
const cheerio = require('cheerio');
const logger = require('../utils/logger');

async function scrapeJobs(config) {
  const jobs = [];
  for (const keyword of config.keywords) {
    try {
      const resp = await axios.get(`https://myportal.com/jobs?q=${encodeURIComponent(keyword)}`, {
        headers: { 'User-Agent': 'Mozilla/5.0 ...' },
        timeout: 15000,
      });
      const $ = cheerio.load(resp.data);
      $('.job-card').each((_, el) => {
        jobs.push({
          external_id: `myportal_${$(el).attr('data-id')}`,
          title:       $(el).find('.title').text().trim(),
          company:     $(el).find('.company').text().trim(),
          location:    $(el).find('.location').text().trim(),
          portal:      'myportal',
          url:         $(el).find('a').attr('href'),
          description: '',
          skills_required: JSON.stringify([]),
          experience_required: '',
          salary: '',
          posted_date: '',
          is_fresher_role: 0,
        });
      });
    } catch (err) {
      logger.error(`myportal: failed for "${keyword}"`, err.message);
    }
  }
  return jobs;
}

module.exports = { scrapeJobs };
```

2. Add it to `hireflow-dashboard/server/scrapers/index.js`:

```javascript
const myportal = require('./myportal');
// Add to PORTALS array:
{ name: 'myportal', module: myportal },
```

That's it. The orchestrator handles scoring, deduplication, and logging automatically.

---

## Architecture

```
┌─────────────────────────────────────────┐
│  Part A — Chrome Extension              │
│  popup (Find/Profile/Fill/Track)        │
│  content scripts (scanner + autofill)   │
│  service worker (reminders, badge)      │
└───────────────┬─────────────────────────┘
                │ GET/POST /api/*
                │ (localhost:3000)
┌───────────────▼─────────────────────────┐
│  Part B — Local Dashboard               │
│  Express API server (:3000)             │
│  node-cron (every 6h)                   │
│  Scrapers: Naukri/LinkedIn/etc.         │
│  Scorer service                         │
│  React frontend (served by Express)     │
└───────────────┬─────────────────────────┘
                │
┌───────────────▼─────────────────────────┐
│  ~/hireflow/hireflow.db  (SQLite)       │
│  Tables: profile, jobs, applications,  │
│          fetch_log, bulk_queue,         │
│          company_cache, digest_log      │
└─────────────────────────────────────────┘
```

---

## Privacy

- All data stored in `~/hireflow/hireflow.db` — copy this file to back up everything
- No telemetry, no analytics, no external services (except job portals for scraping)
- Claude API key (optional) is stored only in your local SQLite database
- Open source — read every file to verify

---

## License

MIT — free to use, modify, and distribute.
