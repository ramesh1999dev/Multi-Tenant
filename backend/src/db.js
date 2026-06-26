'use strict';

const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const ROLES = ['SUPER_ADMIN', 'ORG_ADMIN', 'END_USER'];

/**
 * Create and initialise a SQLite database connection.
 * Tables are created if they do not exist and the role rows are seeded.
 *
 * @param {string} dbPath path to the sqlite file, or ':memory:' for tests
 * @returns {DatabaseSync}
 */
function createDb(dbPath) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS organizations (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      name       TEXT    NOT NULL UNIQUE,
      created_at TEXT    NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS roles (
      id   INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT    NOT NULL UNIQUE
    );

    CREATE TABLE IF NOT EXISTS users (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      email         TEXT    NOT NULL UNIQUE,
      password_hash TEXT    NOT NULL,
      role_id       INTEGER NOT NULL,
      org_id        INTEGER,
      created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (role_id) REFERENCES roles(id),
      FOREIGN KEY (org_id)  REFERENCES organizations(id)
    );

    CREATE TABLE IF NOT EXISTS feature_flags (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      org_id      INTEGER NOT NULL,
      feature_key TEXT    NOT NULL,
      enabled     INTEGER NOT NULL DEFAULT 0,
      created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_at  TEXT    NOT NULL DEFAULT (datetime('now')),
      UNIQUE (org_id, feature_key),
      FOREIGN KEY (org_id) REFERENCES organizations(id)
    );
  `);

  // Seed roles (idempotent).
  const insertRole = db.prepare('INSERT OR IGNORE INTO roles (name) VALUES (?)');
  for (const role of ROLES) {
    insertRole.run(role);
  }

  return db;
}

/** Look up a role id by its name. Throws if the role is unknown. */
function getRoleId(db, name) {
  const row = db.prepare('SELECT id FROM roles WHERE name = ?').get(name);
  if (!row) {
    throw new Error(`Unknown role: ${name}`);
  }
  return row.id;
}

module.exports = { createDb, getRoleId, ROLES };
