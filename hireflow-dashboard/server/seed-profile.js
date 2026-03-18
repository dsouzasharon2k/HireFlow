'use strict';

const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const DB_DIR = path.join(require('os').homedir(), 'hireflow');
const DB_PATH = path.join(DB_DIR, 'hireflow.db');

const profile = {
  name: "Sharon D'Souza",
  email: 'contact@sharondsouza.in',
  phone: '+91 93723 01228',
  city: 'Pune',
  skills: JSON.stringify([
    'Java', 'Spring Boot', 'REST APIs', 'WebSockets', 'JWT', 'Maven',
    'PostgreSQL', 'Redis', 'MySQL', 'SQL',
    'Docker', 'Kubernetes', 'Jenkins', 'GitHub Actions', 'GitLab CI',
    'SonarQube', 'CI/CD',
    'Python', 'Shell Scripting', 'Bash', 'Linux',
    'OpenStack', 'AWS',
    'Prometheus', 'Grafana', 'k6',
    'Nginx', 'Nginx Ingress',
    'Selenium', 'JUnit', 'TestNG', 'Postman', 'Page Object Model',
    'Git', 'GitLab', 'Gerrit',
    'React', 'Node.js', 'JavaScript', 'HTML', 'CSS',
    'Microservices', 'DevOps', 'Agile',
    'HPA', 'Load Testing', 'Performance Testing',
  ]),
  target_roles: JSON.stringify([
    'DevOps Engineer', 'Backend Developer', 'Cloud Support Engineer',
    'Site Reliability Engineer', 'SRE', 'Associate Software Engineer',
    'Systems Engineer', 'QA Automation Engineer', 'SDET',
    'Java Developer', 'Python Developer', 'Software Engineer',
  ]),
  preferred_locations: JSON.stringify([
    'Pune', 'Bangalore', 'Bengaluru', 'Mumbai', 'Hyderabad',
    'Chennai', 'Noida', 'Gurugram', 'Gurgaon', 'Remote',
  ]),
  notice_period: 'Immediate',
  experience_years: 0,
  is_fresher: 1,
  skip_experience_above: 3,
  exclude_keywords: JSON.stringify([
    'Senior', 'Lead', 'Staff', 'Principal', 'Manager', 'Director',
    'Architect', '8+ years', '10+ years',
  ]),
};

const db = new DatabaseSync(DB_PATH);

db.prepare(`
  UPDATE profile SET
    name = ?, email = ?, phone = ?, city = ?,
    skills = ?, target_roles = ?, preferred_locations = ?,
    notice_period = ?, experience_years = ?, is_fresher = ?,
    skip_experience_above = ?, exclude_keywords = ?,
    updated_at = CURRENT_TIMESTAMP
  WHERE id = 1
`).run(
  profile.name, profile.email, profile.phone, profile.city,
  profile.skills, profile.target_roles, profile.preferred_locations,
  profile.notice_period, profile.experience_years, profile.is_fresher,
  profile.skip_experience_above, profile.exclude_keywords
);

console.log('Profile seeded with comprehensive skills from all 6 resumes.');

// Re-score all existing jobs
const { scoreJob, parseArray } = require('./services/scorer');

const updatedProfile = db.prepare('SELECT * FROM profile WHERE id = 1').get();
const profileObj = {
  ...updatedProfile,
  skills: parseArray(updatedProfile.skills),
  target_roles: parseArray(updatedProfile.target_roles),
  preferred_locations: parseArray(updatedProfile.preferred_locations),
  exclude_keywords: parseArray(updatedProfile.exclude_keywords),
};

const allJobs = db.prepare('SELECT * FROM jobs').all();
let rescored = 0;

const updateStmt = db.prepare(`
  UPDATE jobs SET
    match_score = ?, matched_skills = ?, missing_skills = ?,
    grade = ?, traffic_light = ?
  WHERE id = ?
`);

for (const job of allJobs) {
  const result = scoreJob(job, profileObj);
  updateStmt.run(
    result.score,
    JSON.stringify(result.matchedSkills),
    JSON.stringify(result.missingSkills),
    result.grade,
    result.trafficLight,
    job.id
  );
  rescored++;
}

// Print score distribution
const dist = db.prepare('SELECT grade, COUNT(*) as cnt FROM jobs GROUP BY grade').all();
console.log(`\nRe-scored ${rescored} jobs. New distribution:`);
dist.forEach(d => console.log(`  ${d.grade}: ${d.cnt}`));

const top5 = db.prepare('SELECT title, match_score, grade, portal FROM jobs ORDER BY match_score DESC LIMIT 5').all();
console.log('\nTop 5 jobs:');
top5.forEach(j => console.log(`  ${j.match_score}% [${j.grade}] ${j.title} (${j.portal})`));

db.close();
