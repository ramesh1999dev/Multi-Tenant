'use strict';

/**
 * Custom authentication helpers.
 *
 * - Passwords are hashed with scrypt (Node's built-in crypto), with a per-user
 *   random salt. No plaintext passwords are ever stored.
 * - Sessions use a compact, signed token (the same structure a JWT uses:
 *   header.payload.signature, HMAC-SHA256) implemented here with crypto only.
 *
 * No third-party authentication provider or library is used.
 */
const crypto = require('crypto');

// ---- Password hashing ------------------------------------------------------

const SCRYPT_KEYLEN = 64;

/** Hash a plaintext password. Returns "salt:hash" (both hex). */
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex');
  return `${salt}:${derived}`;
}

/** Verify a plaintext password against a stored "salt:hash" value. */
function verifyPassword(password, stored) {
  if (typeof stored !== 'string' || !stored.includes(':')) {
    return false;
  }
  const [salt, hash] = stored.split(':');
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex');
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(derived, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// ---- Token signing / verification -----------------------------------------

function base64url(input) {
  return Buffer.from(input).toString('base64url');
}

function sign(data, secret) {
  return crypto.createHmac('sha256', secret).update(data).digest('base64url');
}

/**
 * Issue a signed token.
 * @param {object} payload claims (e.g. { sub, role, orgId })
 * @param {string} secret
 * @param {number} ttlSeconds time-to-live
 */
function signToken(payload, secret, ttlSeconds) {
  const header = { alg: 'HS256', typ: 'JWT' };
  const now = Math.floor(Date.now() / 1000);
  const body = { ...payload, iat: now, exp: now + ttlSeconds };
  const headerPart = base64url(JSON.stringify(header));
  const bodyPart = base64url(JSON.stringify(body));
  const signingInput = `${headerPart}.${bodyPart}`;
  const signature = sign(signingInput, secret);
  return `${signingInput}.${signature}`;
}

/**
 * Verify and decode a token.
 * @returns {object|null} the payload if valid and unexpired, otherwise null
 */
function verifyToken(token, secret) {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [headerPart, bodyPart, signature] = parts;
  const expected = sign(`${headerPart}.${bodyPart}`, secret);

  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  let payload;
  try {
    payload = JSON.parse(Buffer.from(bodyPart, 'base64url').toString('utf8'));
  } catch {
    return null;
  }

  if (typeof payload.exp === 'number' && Math.floor(Date.now() / 1000) >= payload.exp) {
    return null;
  }
  return payload;
}

module.exports = { hashPassword, verifyPassword, signToken, verifyToken };
