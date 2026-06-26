'use strict';

const express = require('express');
const { authenticate, requireRole } = require('../middleware');
const { createUser, loginUser, ServiceError } = require('../services');

/**
 * Organization Admin routes: signup, login, and feature-flag CRUD scoped to
 * the admin's own organization.
 */
module.exports = function adminRoutes(db) {
  const router = express.Router();

  // Signup as an organization admin (belongs to one organization).
  router.post('/signup', (req, res) => {
    try {
      const { email, password, orgId } = req.body || {};
      const user = createUser(db, { email, password, orgId, roleName: 'ORG_ADMIN' });
      return res.status(201).json(user);
    } catch (err) {
      if (err instanceof ServiceError) return res.status(err.status).json({ error: err.message });
      throw err;
    }
  });

  // Login.
  router.post('/login', (req, res) => {
    try {
      const { email, password } = req.body || {};
      return res.json(loginUser(db, { email, password, roleName: 'ORG_ADMIN' }));
    } catch (err) {
      if (err instanceof ServiceError) return res.status(err.status).json({ error: err.message });
      throw err;
    }
  });

  // ---- Feature flag management (scoped to req.user.orgId) ----

  router.use(authenticate, requireRole('ORG_ADMIN'));

  // List flags for the admin's organization.
  router.get('/flags', (req, res) => {
    const flags = db
      .prepare('SELECT * FROM feature_flags WHERE org_id = ? ORDER BY id')
      .all(req.user.orgId);
    return res.json(flags.map(toFlagDto));
  });

  // Create a flag.
  router.post('/flags', (req, res) => {
    const featureKey = typeof req.body?.feature_key === 'string' ? req.body.feature_key.trim() : '';
    const enabled = req.body?.enabled === true ? 1 : 0;
    if (!featureKey) {
      return res.status(400).json({ error: 'feature_key is required' });
    }

    const dup = db
      .prepare('SELECT id FROM feature_flags WHERE org_id = ? AND feature_key = ?')
      .get(req.user.orgId, featureKey);
    if (dup) {
      return res.status(409).json({ error: 'feature_key already exists for this organization' });
    }

    const info = db
      .prepare('INSERT INTO feature_flags (org_id, feature_key, enabled) VALUES (?, ?, ?)')
      .run(req.user.orgId, featureKey, enabled);
    const flag = db.prepare('SELECT * FROM feature_flags WHERE id = ?').get(info.lastInsertRowid);
    return res.status(201).json(toFlagDto(flag));
  });

  // Update a flag (enable / disable, and optionally rename the key).
  router.put('/flags/:id', (req, res) => {
    const flag = getOwnedFlag(db, req);
    if (!flag) return res.status(404).json({ error: 'feature flag not found' });

    const enabled =
      typeof req.body?.enabled === 'boolean' ? (req.body.enabled ? 1 : 0) : flag.enabled;
    let featureKey = flag.feature_key;
    if (typeof req.body?.feature_key === 'string' && req.body.feature_key.trim()) {
      featureKey = req.body.feature_key.trim();
    }

    db.prepare(
      "UPDATE feature_flags SET enabled = ?, feature_key = ?, updated_at = datetime('now') WHERE id = ?"
    ).run(enabled, featureKey, flag.id);

    const updated = db.prepare('SELECT * FROM feature_flags WHERE id = ?').get(flag.id);
    return res.json(toFlagDto(updated));
  });

  // Delete a flag.
  router.delete('/flags/:id', (req, res) => {
    const flag = getOwnedFlag(db, req);
    if (!flag) return res.status(404).json({ error: 'feature flag not found' });
    db.prepare('DELETE FROM feature_flags WHERE id = ?').run(flag.id);
    return res.status(204).end();
  });

  return router;
};

// Fetch a flag by :id but only if it belongs to the requesting admin's org.
function getOwnedFlag(db, req) {
  const id = parseInt(req.params.id, 10);
  if (Number.isNaN(id)) return null;
  return db
    .prepare('SELECT * FROM feature_flags WHERE id = ? AND org_id = ?')
    .get(id, req.user.orgId);
}

// Normalise the stored integer `enabled` column to a boolean for API clients.
function toFlagDto(flag) {
  return { ...flag, enabled: !!flag.enabled };
}
