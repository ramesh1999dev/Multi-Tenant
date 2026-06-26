'use strict';

const express = require('express');
const { signToken } = require('../auth');
const { authenticate, requireRole } = require('../middleware');
const config = require('../config');

/**
 * Super Admin routes. The Super Admin logs in with static, config-based
 * credentials (no DB user row) and can create / list organizations.
 */
module.exports = function superAdminRoutes(db) {
  const router = express.Router();

  // Login with static credentials.
  router.post('/login', (req, res) => {
    const { email, password } = req.body || {};
    if (email === config.superAdmin.email && password === config.superAdmin.password) {
      const token = signToken(
        { sub: 'superadmin', role: 'SUPER_ADMIN', orgId: null },
        config.tokenSecret,
        config.tokenTtlSeconds
      );
      return res.json({ token, user: { email, role: 'SUPER_ADMIN' } });
    }
    return res.status(401).json({ error: 'invalid credentials' });
  });

  // Create an organization.
  router.post('/organizations', authenticate, requireRole('SUPER_ADMIN'), (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name) {
      return res.status(400).json({ error: 'name is required' });
    }

    const existing = db.prepare('SELECT id FROM organizations WHERE name = ?').get(name);
    if (existing) {
      return res.status(409).json({ error: 'an organization with this name already exists' });
    }

    const info = db.prepare('INSERT INTO organizations (name) VALUES (?)').run(name);
    const org = db.prepare('SELECT * FROM organizations WHERE id = ?').get(info.lastInsertRowid);
    return res.status(201).json(org);
  });

  // List organizations.
  router.get('/organizations', authenticate, requireRole('SUPER_ADMIN'), (req, res) => {
    const orgs = db.prepare('SELECT * FROM organizations ORDER BY id').all();
    return res.json(orgs);
  });

  return router;
};
