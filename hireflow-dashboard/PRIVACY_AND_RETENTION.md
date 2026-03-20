# Privacy and Retention Notes

This app is designed for local-first usage.

## Data handling

- Primary data store: local SQLite database at `~/hireflow/hireflow.db`.
- Logs: `~/hireflow/hireflow.log`.
- Sensitive API key storage is encrypted at rest before DB write.

## Data sent externally

- Job scraping hits configured public job sources.
- Optional AI cover note generation sends prompt data to Anthropic only when key is configured.
- Company research may query public web endpoints (best effort).

## Retention controls

- Endpoint: `POST /api/system/cleanup`
- Current cleanup removes old:
  - `company_cache`
  - `fetch_log`
- Defaults to 30-day retention window for those tables.

## User controls

- Export applications CSV from Settings.
- Remove auth header from local storage in Settings if not needed.
- Rotate/clear Claude API key from Settings.

## Operational recommendations

- Set env vars:
  - `APP_PASSWORD`
  - `HIREFLOW_SECRET`
  - `ALLOWED_ORIGINS`
- Back up DB securely and test restore periodically.
- Do not expose this service publicly without stronger auth/session controls.

