'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { createDb } = require('../src/db');
const { createApp } = require('../src/app');
const config = require('../src/config');

// ---- Test harness ----------------------------------------------------------

let server;
let base;

test.before(async () => {
  const db = createDb(':memory:');
  const app = createApp(db);
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      base = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
});

test.after(() => {
  if (server) server.close();
});

async function call(method, path, { token, body } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  return { status: res.status, data };
}

// ---- Super Admin -----------------------------------------------------------

test('super admin: rejects bad credentials', async () => {
  const res = await call('POST', '/api/superadmin/login', {
    body: { email: config.superAdmin.email, password: 'wrong' },
  });
  assert.equal(res.status, 401);
});

let superToken;
test('super admin: logs in with static credentials', async () => {
  const res = await call('POST', '/api/superadmin/login', {
    body: { email: config.superAdmin.email, password: config.superAdmin.password },
  });
  assert.equal(res.status, 200);
  assert.ok(res.data.token);
  superToken = res.data.token;
});

test('super admin: cannot create org without auth', async () => {
  const res = await call('POST', '/api/superadmin/organizations', { body: { name: 'NoAuth' } });
  assert.equal(res.status, 401);
});

let orgA, orgB;
test('super admin: creates organizations', async () => {
  const a = await call('POST', '/api/superadmin/organizations', {
    token: superToken,
    body: { name: 'Acme' },
  });
  assert.equal(a.status, 201);
  assert.equal(a.data.name, 'Acme');
  orgA = a.data.id;

  const b = await call('POST', '/api/superadmin/organizations', {
    token: superToken,
    body: { name: 'Globex' },
  });
  assert.equal(b.status, 201);
  orgB = b.data.id;
});

test('super admin: rejects duplicate org name', async () => {
  const res = await call('POST', '/api/superadmin/organizations', {
    token: superToken,
    body: { name: 'Acme' },
  });
  assert.equal(res.status, 409);
});

test('super admin: lists organizations', async () => {
  const res = await call('GET', '/api/superadmin/organizations', { token: superToken });
  assert.equal(res.status, 200);
  assert.ok(res.data.length >= 2);
});

test('public: lists organizations for signup dropdowns', async () => {
  const res = await call('GET', '/api/organizations');
  assert.equal(res.status, 200);
  assert.ok(res.data.every((o) => 'id' in o && 'name' in o));
});

// ---- Organization Admin ----------------------------------------------------

let adminAToken, adminBToken;

test('admin: signup requires a valid organization', async () => {
  const res = await call('POST', '/api/admin/signup', {
    body: { email: 'a@acme.com', password: 'secret1', orgId: 99999 },
  });
  assert.equal(res.status, 400);
});

test('admin: signup and login (org A and org B)', async () => {
  const s1 = await call('POST', '/api/admin/signup', {
    body: { email: 'admin@acme.com', password: 'secret1', orgId: orgA },
  });
  assert.equal(s1.status, 201);

  const s2 = await call('POST', '/api/admin/signup', {
    body: { email: 'admin@globex.com', password: 'secret1', orgId: orgB },
  });
  assert.equal(s2.status, 201);

  const l1 = await call('POST', '/api/admin/login', {
    body: { email: 'admin@acme.com', password: 'secret1' },
  });
  assert.equal(l1.status, 200);
  adminAToken = l1.data.token;

  const l2 = await call('POST', '/api/admin/login', {
    body: { email: 'admin@globex.com', password: 'secret1' },
  });
  assert.equal(l2.status, 200);
  adminBToken = l2.data.token;
});

test('admin: rejects duplicate email signup', async () => {
  const res = await call('POST', '/api/admin/signup', {
    body: { email: 'admin@acme.com', password: 'secret1', orgId: orgA },
  });
  assert.equal(res.status, 409);
});

test('admin: rejects short password', async () => {
  const res = await call('POST', '/api/admin/signup', {
    body: { email: 'short@acme.com', password: '123', orgId: orgA },
  });
  assert.equal(res.status, 400);
});

test('admin: wrong password fails login', async () => {
  const res = await call('POST', '/api/admin/login', {
    body: { email: 'admin@acme.com', password: 'nope' },
  });
  assert.equal(res.status, 401);
});

let flagId;
test('admin: creates, lists, updates and deletes flags', async () => {
  const create = await call('POST', '/api/admin/flags', {
    token: adminAToken,
    body: { feature_key: 'new_dashboard', enabled: false },
  });
  assert.equal(create.status, 201);
  assert.equal(create.data.feature_key, 'new_dashboard');
  assert.equal(create.data.enabled, false);
  flagId = create.data.id;

  const list = await call('GET', '/api/admin/flags', { token: adminAToken });
  assert.equal(list.status, 200);
  assert.equal(list.data.length, 1);

  const upd = await call('PUT', `/api/admin/flags/${flagId}`, {
    token: adminAToken,
    body: { enabled: true },
  });
  assert.equal(upd.status, 200);
  assert.equal(upd.data.enabled, true);

  const del = await call('DELETE', `/api/admin/flags/${flagId}`, { token: adminAToken });
  assert.equal(del.status, 204);

  const after = await call('GET', '/api/admin/flags', { token: adminAToken });
  assert.equal(after.data.length, 0);
});

test('admin: duplicate feature_key in same org is rejected', async () => {
  await call('POST', '/api/admin/flags', { token: adminAToken, body: { feature_key: 'dup' } });
  const res = await call('POST', '/api/admin/flags', {
    token: adminAToken,
    body: { feature_key: 'dup' },
  });
  assert.equal(res.status, 409);
});

test('admin: feature flags are isolated per organization (multi-tenancy)', async () => {
  await call('POST', '/api/admin/flags', {
    token: adminAToken,
    body: { feature_key: 'acme_only', enabled: true },
  });

  // Org B admin should not see org A's flags.
  const listB = await call('GET', '/api/admin/flags', { token: adminBToken });
  assert.ok(!listB.data.some((f) => f.feature_key === 'acme_only'));

  // Org B admin cannot modify org A's flag id.
  const acme = (await call('GET', '/api/admin/flags', { token: adminAToken })).data.find(
    (f) => f.feature_key === 'acme_only'
  );
  const cross = await call('PUT', `/api/admin/flags/${acme.id}`, {
    token: adminBToken,
    body: { enabled: false },
  });
  assert.equal(cross.status, 404);
});

test('admin: super admin token cannot access admin flag routes (role enforcement)', async () => {
  const res = await call('GET', '/api/admin/flags', { token: superToken });
  assert.equal(res.status, 403);
});

// ---- End User --------------------------------------------------------------

let userAToken;
test('user: signup and login under org A', async () => {
  const s = await call('POST', '/api/user/signup', {
    body: { email: 'user@acme.com', password: 'secret1', orgId: orgA },
  });
  assert.equal(s.status, 201);

  const l = await call('POST', '/api/user/login', {
    body: { email: 'user@acme.com', password: 'secret1' },
  });
  assert.equal(l.status, 200);
  userAToken = l.data.token;
});

test('user: check reflects the flag state for the user org', async () => {
  // acme_only was enabled for org A above.
  const enabled = await call('POST', '/api/user/check', {
    token: userAToken,
    body: { feature_key: 'acme_only' },
  });
  assert.equal(enabled.status, 200);
  assert.equal(enabled.data.enabled, true);
  assert.equal(enabled.data.exists, true);

  // Unknown feature -> disabled + exists:false.
  const unknown = await call('POST', '/api/user/check', {
    token: userAToken,
    body: { feature_key: 'does_not_exist' },
  });
  assert.equal(unknown.data.enabled, false);
  assert.equal(unknown.data.exists, false);
});

test('user: cannot reach the check endpoint without a token', async () => {
  const res = await call('POST', '/api/user/check', { body: { feature_key: 'acme_only' } });
  assert.equal(res.status, 401);
});

test('user: admin token cannot call the user check endpoint (role enforcement)', async () => {
  const res = await call('POST', '/api/user/check', {
    token: adminAToken,
    body: { feature_key: 'acme_only' },
  });
  assert.equal(res.status, 403);
});

test('user: a tampered token is rejected', async () => {
  const res = await call('POST', '/api/user/check', {
    token: userAToken.slice(0, -2) + 'xx',
    body: { feature_key: 'acme_only' },
  });
  assert.equal(res.status, 401);
});
