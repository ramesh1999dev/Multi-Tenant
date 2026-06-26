'use strict';

const express = require('express');

const superAdminRoutes = require('./routes/superadmin');
const adminRoutes = require('./routes/admin');
const userRoutes = require('./routes/user');

/**
 * Build the Express application around an initialised database connection.
 * Kept as a factory so tests can inject an in-memory database.
 *
 * @param {import('node:sqlite').DatabaseSync} db
 */
function createApp(db) {
  const app = express();

  // CORS: allow the separate frontend (opened as a file or on any local port)
  // to call this API. In production, lock this down to your actual frontend origin.
  app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });

  app.use(express.json());

  // Health check.
  app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

  // Public: minimal organization list used to populate signup dropdowns in the
  // Admin / User frontends. Returns only id + name (no sensitive data).
  app.get('/api/organizations', (req, res) => {
    const orgs = db.prepare('SELECT id, name FROM organizations ORDER BY name').all();
    res.json(orgs);
  });

  app.use('/api/superadmin', superAdminRoutes(db));
  app.use('/api/admin', adminRoutes(db));
  app.use('/api/user', userRoutes(db));

  // 404 for unmatched API routes.
  app.use('/api', (req, res) => res.status(404).json({ error: 'not found' }));

  // Central error handler.
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ error: 'internal server error' });
  });

  return app;
}

module.exports = { createApp };
