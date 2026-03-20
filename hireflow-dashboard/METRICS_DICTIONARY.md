# Metrics Dictionary

Use these definitions consistently in product discussions and interviews.

## Core funnel metrics

- `totalJobsFetched`: count of rows in `jobs`.
- `strongMatchesCount`: count of `jobs.grade = 'strong'`.
- `totalApplied`: count of `applications.status != 'Saved'`.
- `responded`: count of `applications.status IN ('OA','Interview','Offer')`.
- `avgResponseRate`: `responded / totalApplied` as percent (rounded).

## Time metrics

- `avgDaysToResponse`: average day difference between `applied_date` and `interview_date` for statuses `Interview`/`Offer`.

## Skill metrics

- `topSkillsInDemand`: top frequency of normalized `jobs.skills_required`.
- `skillsYouAreMissing`: top frequency of normalized `jobs.missing_skills` for `grade IN ('strong','good')`.

## Quality notes

- Scraped data can contain noisy skill strings.
- Metrics are local-database scoped (single user context).
- Date-based metrics depend on proper `applied_date`/`interview_date` capture.

