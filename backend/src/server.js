'use strict';

const { createDb } = require('./db');
const { createApp } = require('./app');
const config = require('./config');

const db = createDb(config.dbPath);
const app = createApp(db);

app.listen(config.port, () => {
  console.log(`\nFeature-flag API listening on http://localhost:${config.port}`);
  console.log(`  API health     : http://localhost:${config.port}/api/health`);
  console.log(`\n  Open these in your browser:`);
  console.log(`  Super Admin UI : frontend/super-admin/index.html`);
  console.log(`  Admin UI       : frontend/admin/index.html`);
  console.log(`  User UI        : frontend/user/index.html`);
});
