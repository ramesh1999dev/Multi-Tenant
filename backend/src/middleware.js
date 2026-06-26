'use strict';

const { verifyToken } = require('./auth');
const config = require('./config');

/**
 * Express middleware that authenticates a request from the `Authorization:
 * Bearer <token>` header. On success it attaches `req.user` with the token
 * claims ({ sub, role, orgId, ... }). On failure it responds 401.
 */
function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return res.status(401).json({ error: 'Missing or malformed Authorization header' });
  }

  const payload = verifyToken(match[1], config.tokenSecret);
  if (!payload) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }

  req.user = payload;
  next();
}

/**
 * Express middleware factory that ensures the authenticated user has one of the
 * allowed roles. Must run after `authenticate`.
 */
function requireRole(...roles) {
  return function (req, res, next) {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden: insufficient role' });
    }
    next();
  };
}

module.exports = { authenticate, requireRole };
