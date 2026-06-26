'use strict';

const express = require('express');
const { authenticate, requireRole } = require('../middleware');
const { createUser, loginUser, ServiceError } = require('../services');

/**
 * End User routes: signup, login, and checking whether a feature is enabled for
 * the user's own organization.
 */
module.exports = function userRoutes(db) {
  const router = express.Router();

  router.post('/signup', (req, res) => {
    try {
      const { email, password, orgId } = req.body || {};
      const user = createUser(db, { email, password, orgId, roleName: 'END_USER' });
      return res.status(201).json(user);
    } catch (err) {
      if (err instanceof ServiceError) return res.status(err.status).json({ error: err.message });
      throw err;
    }
  });

  router.post('/login', (req, res) => {
    try {
      const { email, password } = req.body || {};
      return res.json(loginUser(db, { email, password, roleName: 'END_USER' }));
    } catch (err) {
      if (err instanceof ServiceError) return res.status(err.status).json({ error: err.message });
      throw err;
    }
  });

  // Check whether a feature is enabled for the user's organization.
  router.post('/check', authenticate, requireRole('END_USER'), (req, res) => {
    const featureKey = typeof req.body?.feature_key === 'string' ? req.body.feature_key.trim() : '';
    if (!featureKey) {
      return res.status(400).json({ error: 'feature_key is required' });
    }

    const flag = db
      .prepare('SELECT enabled FROM feature_flags WHERE org_id = ? AND feature_key = ?')
      .get(req.user.orgId, featureKey);

    return res.json({
      feature_key: featureKey,
      // A feature that was never defined for the org is treated as disabled.
      enabled: flag ? !!flag.enabled : false,
      exists: !!flag,
    });
  });

  return router;
};
