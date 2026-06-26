'use strict';

const { hashPassword, verifyPassword, signToken } = require('./auth');
const { getRoleId } = require('./db');
const config = require('./config');

/**
 * A typed error so route handlers can map failures to HTTP status codes.
 */
class ServiceError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/**
 * Register a new user (ORG_ADMIN or END_USER) that belongs to an organization.
 */
function createUser(db, { email, password, orgId, roleName }) {
  email = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!email || !password) {
    throw new ServiceError(400, 'email and password are required');
  }
  if (String(password).length < 6) {
    throw new ServiceError(400, 'password must be at least 6 characters');
  }

  const org = db.prepare('SELECT id FROM organizations WHERE id = ?').get(orgId);
  if (!org) {
    throw new ServiceError(400, 'orgId does not reference a valid organization');
  }

  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (exists) {
    throw new ServiceError(409, 'a user with this email already exists');
  }

  const roleId = getRoleId(db, roleName);
  const info = db
    .prepare('INSERT INTO users (email, password_hash, role_id, org_id) VALUES (?, ?, ?, ?)')
    .run(email, hashPassword(password), roleId, orgId);

  return { id: info.lastInsertRowid, email, orgId, role: roleName };
}

/**
 * Authenticate a user with the given role and return a signed session token.
 */
function loginUser(db, { email, password, roleName }) {
  email = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const roleId = getRoleId(db, roleName);
  const user = db
    .prepare('SELECT * FROM users WHERE email = ? AND role_id = ?')
    .get(email, roleId);

  if (!user || !verifyPassword(password, user.password_hash)) {
    throw new ServiceError(401, 'invalid credentials');
  }

  const token = signToken(
    { sub: user.id, role: roleName, orgId: user.org_id },
    config.tokenSecret,
    config.tokenTtlSeconds
  );

  return { token, user: { id: user.id, email: user.email, orgId: user.org_id, role: roleName } };
}

module.exports = { ServiceError, createUser, loginUser };
