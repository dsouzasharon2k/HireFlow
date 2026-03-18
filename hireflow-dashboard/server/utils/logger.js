/**
 * logger.js
 * Simple file + console logger.
 * Writes to ~/hireflow/hireflow.log and stdout/stderr.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');

const LOG_DIR = path.join(os.homedir(), 'hireflow');
const LOG_PATH = path.join(LOG_DIR, 'hireflow.log');

/** Ensure log directory exists before writing */
if (!fs.existsSync(LOG_DIR)) {
  fs.mkdirSync(LOG_DIR, { recursive: true });
}

/**
 * Formats a log line with timestamp and level.
 * @param {string} level - LOG LEVEL label
 * @param {string} message - Human-readable message
 * @param {any} [extra] - Optional extra data (stringified)
 * @returns {string}
 */
function formatLine(level, message, extra) {
  const ts = new Date().toISOString();
  const extraStr = extra
    ? ' ' + (extra instanceof Error ? extra.stack : JSON.stringify(extra))
    : '';
  return `[${ts}] [${level}] ${message}${extraStr}`;
}

/**
 * Appends a line to the log file (fire-and-forget, no throw).
 * @param {string} line
 */
function writeToFile(line) {
  try {
    fs.appendFileSync(LOG_PATH, line + '\n');
  } catch (_) {
    // Never crash the app because of a logging failure
  }
}

const logger = {
  /**
   * @param {string} message
   * @param {any} [extra]
   */
  info(message, extra) {
    const line = formatLine('INFO ', message, extra);
    console.log(line);
    writeToFile(line);
  },

  /**
   * @param {string} message
   * @param {any} [extra]
   */
  warn(message, extra) {
    const line = formatLine('WARN ', message, extra);
    console.warn(line);
    writeToFile(line);
  },

  /**
   * @param {string} message
   * @param {any} [extra]
   */
  error(message, extra) {
    const line = formatLine('ERROR', message, extra);
    console.error(line);
    writeToFile(line);
  },

  /**
   * @param {string} message
   * @param {any} [extra]
   */
  debug(message, extra) {
    if (process.env.NODE_ENV === 'development') {
      const line = formatLine('DEBUG', message, extra);
      console.log(line);
      writeToFile(line);
    }
  },

  /** Absolute path to the log file (used by settings page). */
  logPath: LOG_PATH,
};

module.exports = logger;
