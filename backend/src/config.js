'use strict';

/**
 * Central configuration. Values can be overridden via environment variables,
 * otherwise sensible defaults are used. The Super Admin uses static,
 * config-based credentials as required by the assignment.
 */
module.exports = {
  port: parseInt(process.env.PORT || '3000', 10),

  // Secret used to sign auth tokens (custom HMAC-based tokens, no 3rd-party auth).
  tokenSecret: process.env.TOKEN_SECRET || 'dev-only-secret-change-me',

  // How long an issued token stays valid (seconds).
  tokenTtlSeconds: parseInt(process.env.TOKEN_TTL_SECONDS || '86400', 10),

  // Static Super Admin credentials.
  superAdmin: {
    email: process.env.SUPER_ADMIN_EMAIL || 'superadmin@byepo.com',
    password: process.env.SUPER_ADMIN_PASSWORD || 'SuperSecret123!',
  },

  // SQLite database file. ':memory:' can be used for tests.
  dbPath: process.env.DB_PATH || require('path').join(__dirname, '..', 'data', 'app.db'),
};
