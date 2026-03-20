/**
 * db.js
 * SQLite singleton using Node.js built-in node:sqlite (Node 22.5+).
 * No native compilation needed — zero extra packages.
 *
 * Exposes a better-sqlite3-compatible interface so all routes and
 * scrapers work without any changes.
 */

'use strict';

const path = require('path');
const fs = require('fs');
const os = require('os');
const { DatabaseSync } = require('node:sqlite');
const logger = require('../utils/logger');

const DB_DIR = path.join(os.homedir(), 'hireflow');
const DB_PATH = path.join(DB_DIR, 'hireflow.db');
const SCHEMA_PATH = path.join(__dirname, 'schema.sql');

/** Ensure ~/hireflow/ directory exists */
if (!fs.existsSync(DB_DIR)) {
  fs.mkdirSync(DB_DIR, { recursive: true });
  logger.info(`Created database directory: ${DB_DIR}`);
}

/** Open (or create) the database file */
const raw = new DatabaseSync(DB_PATH);

/**
 * node:sqlite uses `{ '@key': value }` for named params, but our SQL uses
 * `@key` placeholders and we pass plain `{ key: value }` objects everywhere
 * (better-sqlite3 style).  This helper prefixes keys automatically so no
 * other file needs to change.
 *
 * Also converts `undefined` → `null` so INSERT statements with optional
 * fields don't throw.
 *
 * @param {any[]} args - arguments passed to run/get/all
 * @returns {any[]} normalised arguments for node:sqlite
 */
function normaliseArgs(args) {
  if (
    args.length === 1 &&
    args[0] !== null &&
    typeof args[0] === 'object' &&
    !Array.isArray(args[0])
  ) {
    const raw = args[0];
    const prefixed = {};
    for (const [k, v] of Object.entries(raw)) {
      const key =
        k.startsWith('@') || k.startsWith(':') || k.startsWith('$')
          ? k
          : `@${k}`;
      prefixed[key] = v === undefined ? null : v;
    }
    return [prefixed];
  }
  // Positional args — convert undefined to null
  return args.map((a) => (a === undefined ? null : a));
}

/**
 * Wraps a raw node:sqlite statement to match the better-sqlite3 API:
 *   stmt.run(...) / stmt.get(...) / stmt.all(...)
 *
 * @param {object} stmt - raw node:sqlite prepared statement
 * @returns {object} wrapped statement
 */
function wrapStmt(stmt) {
  return {
    run(...args) {
      return stmt.run(...normaliseArgs(args));
    },
    get(...args) {
      return stmt.get(...normaliseArgs(args));
    },
    all(...args) {
      return stmt.all(...normaliseArgs(args));
    },
  };
}

/**
 * Public db object — mirrors the better-sqlite3 interface used everywhere.
 */
const db = {
  /**
   * Prepares a SQL statement and returns a run/get/all wrapper.
   * @param {string} sql
   * @returns {{ run: Function, get: Function, all: Function }}
   */
  prepare(sql) {
    return wrapStmt(raw.prepare(sql));
  },

  /**
   * Executes one or more SQL statements (no result returned).
   * Used for schema init and PRAGMA calls.
   * @param {string} sql
   */
  exec(sql) {
    raw.exec(sql);
  },

  /**
   * Runs a function within a SQL transaction.
   * Automatically commits on success and rolls back on failure.
   * @param {() => any} fn
   * @returns {any}
   */
  transaction(fn) {
    raw.exec('BEGIN');
    try {
      const result = fn();
      raw.exec('COMMIT');
      return result;
    } catch (err) {
      raw.exec('ROLLBACK');
      throw err;
    }
  },

  /** Exposes the raw DatabaseSync in case it's ever needed directly. */
  _raw: raw,
};

/** Enable WAL mode and foreign keys via exec (no pragma() method in node:sqlite) */
try {
  raw.exec('PRAGMA journal_mode = WAL');
  raw.exec('PRAGMA foreign_keys = ON');
} catch (err) {
  logger.warn('Could not set PRAGMAs', err.message);
}

/** Run schema migrations on startup */
try {
  const schema = fs.readFileSync(SCHEMA_PATH, 'utf8');
  raw.exec(schema);

  // Lightweight migration: add dedupe key column if missing.
  const cols = raw.prepare(`PRAGMA table_info(jobs)`).all();
  const hasDedupeKey = cols.some((c) => c.name === 'company_title_key');
  if (!hasDedupeKey) {
    raw.exec(`ALTER TABLE jobs ADD COLUMN company_title_key TEXT`);
  }
  const profileCols = raw.prepare(`PRAGMA table_info(profile)`).all();
  const hasDegree = profileCols.some((c) => c.name === 'degree');
  const hasGradYear = profileCols.some((c) => c.name === 'graduation_year');
  if (!hasDegree) {
    raw.exec(`ALTER TABLE profile ADD COLUMN degree TEXT DEFAULT 'MCA'`);
  }
  if (!hasGradYear) {
    raw.exec(`ALTER TABLE profile ADD COLUMN graduation_year INTEGER DEFAULT 2023`);
  }
  raw.exec(`
    UPDATE jobs
    SET company_title_key = LOWER(TRIM(COALESCE(company, ''))) || '::' || LOWER(TRIM(COALESCE(title, '')))
    WHERE company_title_key IS NULL OR company_title_key = ''
  `);
  raw.exec(`CREATE INDEX IF NOT EXISTS idx_jobs_company_title_key ON jobs(company_title_key)`);
  logger.info(`Database ready at ${DB_PATH}`);
} catch (err) {
  logger.error('Failed to initialise database schema', err);
  process.exit(1);
}

module.exports = db;
