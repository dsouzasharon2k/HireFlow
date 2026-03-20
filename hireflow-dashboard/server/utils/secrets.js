'use strict';

const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const logger = require('./logger');

const PREFIX = 'enc:v1:';
const SECRET_DIR = path.join(os.homedir(), 'hireflow');
const SECRET_PATH = path.join(SECRET_DIR, '.secret');

function getOrCreateSecret() {
  const fromEnv = process.env.HIREFLOW_SECRET;
  if (fromEnv && fromEnv.length >= 16) return fromEnv;

  try {
    if (!fs.existsSync(SECRET_DIR)) fs.mkdirSync(SECRET_DIR, { recursive: true });
    if (!fs.existsSync(SECRET_PATH)) {
      const generated = crypto.randomBytes(48).toString('hex');
      fs.writeFileSync(SECRET_PATH, generated, { encoding: 'utf8', mode: 0o600 });
      logger.info('Created local encryption secret at ~/hireflow/.secret');
      return generated;
    }
    return fs.readFileSync(SECRET_PATH, 'utf8').trim();
  } catch (err) {
    logger.warn('Secret bootstrap failed, falling back to env-only secret');
    return fromEnv || '';
  }
}

function keyMaterial() {
  return crypto.createHash('sha256').update(getOrCreateSecret()).digest();
}

function encryptIfPresent(plain) {
  if (!plain) return '';
  if (String(plain).startsWith(PREFIX)) return plain;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', keyMaterial(), iv);
  const enc = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString('base64')}.${enc.toString('base64')}.${tag.toString('base64')}`;
}

function decryptIfPresent(value) {
  if (!value) return '';
  const str = String(value);
  if (!str.startsWith(PREFIX)) return str; // backward compatibility for legacy plaintext rows
  const payload = str.slice(PREFIX.length);
  const [ivB64, encB64, tagB64] = payload.split('.');
  const decipher = crypto.createDecipheriv('aes-256-gcm', keyMaterial(), Buffer.from(ivB64, 'base64'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  const dec = Buffer.concat([
    decipher.update(Buffer.from(encB64, 'base64')),
    decipher.final(),
  ]);
  return dec.toString('utf8');
}

module.exports = { encryptIfPresent, decryptIfPresent };

