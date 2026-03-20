'use strict';

const ALLOWED_PORTALS = new Set(['naukri', 'linkedin', 'internshala', 'foundit', 'telegram', 'indeed', 'glassdoor', 'remoteok', 'cutshort']);
const ALLOWED_GRADES = new Set(['strong', 'good', 'weak']);
const ALLOWED_TRAFFIC = new Set(['green', 'yellow', 'red', 'research']);
const ALLOWED_STATUS = new Set(['saved', 'applied', 'new', 'unapplied', 'rejected']);

function parseMulti(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.filter(Boolean);
  return String(value)
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
}

function normalizeFilters(query) {
  // Validate and clamp user input early so SQL builder only deals with
  // trusted, normalized values.
  const filters = {
    portal: parseMulti(query.portal).filter((v) => ALLOWED_PORTALS.has(v)),
    grade: parseMulti(query.grade).filter((v) => ALLOWED_GRADES.has(v)),
    traffic: parseMulti(query.traffic).filter((v) => ALLOWED_TRAFFIC.has(v)),
    status: ALLOWED_STATUS.has(query.status) ? query.status : '',
    keyword: (query.keyword || '').trim().slice(0, 120),
    location: (query.location || '').trim().slice(0, 120),
    minLpa: Math.max(0, parseFloat(query.minLpa) || 0),
    maxLpa: Math.max(0, parseFloat(query.maxLpa) || 0),
    fresherOnly: query.fresherOnly === '1' || query.fresherOnly === 1 || query.fresherOnly === true,
    excludeInternships:
      query.excludeInternships === '1' || query.excludeInternships === 1 || query.excludeInternships === true,
    page: Math.max(1, parseInt(query.page, 10) || 1),
    limit: Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20)),
  };
  if (filters.maxLpa > 0 && filters.maxLpa < filters.minLpa) {
    const temp = filters.minLpa;
    filters.minLpa = filters.maxLpa;
    filters.maxLpa = temp;
  }
  return filters;
}

function buildJobsWhere(filters) {
  // This function is deterministic: same filters -> same where/params shape.
  // Keeping SQL assembly here makes route handlers much cleaner.
  const conditions = [];
  const params = [];

  if (filters.portal.length) {
    conditions.push(`portal IN (${filters.portal.map(() => '?').join(',')})`);
    params.push(...filters.portal);
  }
  if (filters.grade.length) {
    conditions.push(`grade IN (${filters.grade.map(() => '?').join(',')})`);
    params.push(...filters.grade);
  }
  if (filters.traffic.length) {
    conditions.push(`traffic_light IN (${filters.traffic.map(() => '?').join(',')})`);
    params.push(...filters.traffic);
  }
  if (filters.status === 'saved') {
    conditions.push(`is_saved = 1`);
  } else if (filters.status === 'applied') {
    conditions.push(`is_applied = 1`);
  } else if (filters.status === 'rejected') {
    conditions.push(`id IN (SELECT job_id FROM applications WHERE status = 'Rejected')`);
  } else if (filters.status === 'new') {
    conditions.push(`is_saved = 0 AND is_applied = 0`);
  } else if (filters.status === 'unapplied') {
    conditions.push(`is_applied = 0`);
  }
  if (filters.keyword) {
    conditions.push(`(title LIKE ? OR company LIKE ?)`);
    params.push(`%${filters.keyword}%`, `%${filters.keyword}%`);
  }
  if (filters.location) {
    conditions.push(`location LIKE ?`);
    params.push(`%${filters.location}%`);
  }
  if (filters.fresherOnly) {
    conditions.push(`is_fresher_role = 1`);
  }
  if (filters.excludeInternships) {
    conditions.push(`
      LOWER(COALESCE(title, '')) NOT LIKE '%intern%'
      AND LOWER(COALESCE(experience_required, '')) NOT LIKE '%intern%'
      AND LOWER(COALESCE(description, '')) NOT LIKE '%intern%'
    `);
  }

  return {
    where: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '',
    params,
  };
}

module.exports = { normalizeFilters, buildJobsWhere };
