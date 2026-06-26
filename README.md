# Multi-Tenant Feature Flag Management System

A small SaaS-style feature-flag system built for the Byepo Technologies assignment.

It contains a **Node.js / Express** backend with a **SQLite** database and **three
separate frontend applications** (Super Admin, Organization Admin, End User).

- A **Super Admin** (static credentials) creates and views organizations.
- **Organization Admins** sign up / log in and manage feature flags scoped to
  their own organization.
- **End Users** sign up / log in and check whether a feature is enabled for
  their organization.

---

## Tech choices

| Concern        | Choice | Notes |
|----------------|--------|-------|
| Backend        | Node.js + Express | |
| Database       | SQLite via Node's built-in `node:sqlite` | Real SQL, persistent, **zero native/3rd-party dependency** |
| Authentication | Custom (Node `crypto`) | scrypt password hashing + HMAC-SHA256 signed tokens. **No Auth0 / Firebase / Cognito / JWT library.** |
| Frontend       | Plain HTML + vanilla JS | Three separate static apps in the `frontend/` folder |

The only runtime dependency is **Express**. No native compilation is required.

---

## Project layout

```
Multi-Tenant/
├── README.md
├── backend/                      # Node.js API
│   ├── package.json
│   ├── src/
│   │   ├── server.js             # entry point (wires db + app, listens)
│   │   ├── app.js                # Express app factory (testable)
│   │   ├── config.js             # config + static super-admin credentials
│   │   ├── db.js                 # SQLite schema + role seeding
│   │   ├── auth.js               # password hashing + token sign/verify (crypto)
│   │   ├── middleware.js         # authenticate + requireRole
│   │   ├── services.js           # shared user signup/login logic
│   │   └── routes/
│   │       ├── superadmin.js
│   │       ├── admin.js
│   │       └── user.js
│   ├── data/
│   │   └── app.db                # SQLite database file (auto-created on first run)
│   └── test/
│       └── api.test.js           # 21 integration tests (node:test)
└── frontend/                     # Three separate HTML apps
    ├── package.json
    ├── style.css                 # shared stylesheet
    ├── index.html                # landing page
    ├── super-admin/
    │   └── index.html
    ├── admin/
    │   └── index.html
    └── user/
        └── index.html
```

---

## Getting started

Requires **Node.js 22.5+** (uses the built-in `node:sqlite` module; developed on Node 24).

### 1. Start the Backend (Terminal 1)

```bash
cd backend
npm install        # installs Express + nodemon
npm run dev        # starts API on http://localhost:3000 (auto-restarts on changes)
```

You will see:

```
Feature-flag API listening on http://localhost:3000
  API health     : http://localhost:3000/api/health

  Open these in your browser:
  Super Admin UI : frontend/super-admin/index.html
  Admin UI       : frontend/admin/index.html
  User UI        : frontend/user/index.html
```

### 2. Start the Frontend (Terminal 2)

```bash
cd frontend
npm run dev        # starts on http://localhost:5500 (auto-reloads on changes)
```

Then open your browser at **http://localhost:5500**

| App | URL |
|-----|-----|
| Landing page | http://localhost:5500 |
| Super Admin  | http://localhost:5500/super-admin/index.html |
| Admin        | http://localhost:5500/admin/index.html |
| End User     | http://localhost:5500/user/index.html |

### Super Admin credentials (static / config-based)

```
email:    superadmin@byepo.com
password: SuperSecret123!
```

These can be overridden via the `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD`
environment variables (see `backend/src/config.js`).

### End-to-end demo flow

1. **Super Admin** → log in → create an organization (e.g. `Acme`).
2. **Admin** → *Sign up* tab → pick `Acme`, register, then log in →
   create a flag `new_dashboard` and enable it.
3. **End User** → *Sign up* tab → pick `Acme`, register, then log in →
   type `new_dashboard` → click **Check** → shows **ENABLED**.

---

## Running the tests

```bash
cd backend
npm test
```

21 integration tests run against an in-memory database and cover login,
role enforcement, validation, full feature-flag CRUD, **multi-tenant isolation**
(one org cannot see or modify another org's flags), and the user feature check.

---

## Data model

- **organizations** — `id`, `name` (unique), `created_at`
- **roles** — `id`, `name` (`SUPER_ADMIN`, `ORG_ADMIN`, `END_USER`), seeded at startup
- **users** — `id`, `email` (unique), `password_hash`, `role_id`, `org_id`, `created_at`
- **feature_flags** — `id`, `org_id`, `feature_key`, `enabled`, `created_at`,
  `updated_at`; unique on `(org_id, feature_key)`

---

## API reference

All request/response bodies are JSON. Protected routes require
`Authorization: Bearer <token>`.

### Public
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/health` | Health check |
| GET | `/api/organizations` | List orgs (`id`, `name`) — used by signup dropdowns |

### Super Admin
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/superadmin/login` | — | Login with static credentials |
| POST | `/api/superadmin/organizations` | SUPER_ADMIN | Create organization |
| GET | `/api/superadmin/organizations` | SUPER_ADMIN | List organizations |

### Organization Admin
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/admin/signup` | — | Sign up (`email`, `password`, `orgId`) |
| POST | `/api/admin/login` | — | Login |
| GET | `/api/admin/flags` | ORG_ADMIN | List flags for own org |
| POST | `/api/admin/flags` | ORG_ADMIN | Create flag (`feature_key`, `enabled?`) |
| PUT | `/api/admin/flags/:id` | ORG_ADMIN | Update / enable / disable |
| DELETE | `/api/admin/flags/:id` | ORG_ADMIN | Delete |

### End User
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/user/signup` | — | Sign up (`email`, `password`, `orgId`) |
| POST | `/api/user/login` | — | Login |
| POST | `/api/user/check` | END_USER | Check a feature (`feature_key`) → `{ enabled, exists }` |

---

## Engineering notes & trade-offs

- **Multi-tenancy** is enforced server-side: every flag query is filtered by the
  `orgId` embedded in the authenticated token, so an admin can only ever read or
  write flags for their own organization (verified by tests).
- **End Users authenticate** so the system knows their organization with
  certainty, rather than trusting a client-supplied org id on the check form.
- **Auth is fully custom** — scrypt with per-user salt for passwords, and a
  compact HMAC-SHA256 signed token (same shape as a JWT) built with `crypto`.
  No third-party auth provider or token library is used.
- The Super Admin has **no database row**; it authenticates purely against
  config-based static credentials as the assignment specifies.
- An **undefined** feature for an org is reported as `enabled: false` with
  `exists: false`, distinguishing "disabled" from "never created".
- The app is structured as factories (`createDb`, `createApp`) so tests inject an
  in-memory database without touching the on-disk one.
- **Frontend and backend are fully separated**: the frontend is plain static HTML
  served independently; CORS is enabled on the backend so both can run on
  different ports.
