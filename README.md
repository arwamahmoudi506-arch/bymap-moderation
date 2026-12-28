# ByMap PFE 2027 Selection Test — Moderation Console

A small moderation and statistics console built for the ByMap PFE selection test (PRD-01).
It reproduces a part of ByMap's back-office: handling reports on posts, keeping a complete audit
record of every action, and showing basic usage statistics. All data is synthetic.

## 1. Project description and objectives

ByMap connects residents with places, shops and offers in their city. Every post is tied to a place.
Users can report a post. This console lets staff handle those reports in a controlled way:

- Review a queue of reports, oldest first, with filters and pagination.
- Take one of four decisions: dismiss, remove the post, warn the author, or suspend the author.
- Close every open report on the same post with one decision.
- Keep an append-only audit log with who, what, when, and state before and after.
- Display reports received and handled per day and per city, plus average handling time.

The scope is the **core only** from PRD-01. Optional extensions (notification campaigns, control
group, CI) were deliberately not implemented.

## 2. Technologies used

| Layer | Technology | Reason |
| --- | --- | --- |
| Runtime | Node.js 24.14.0 | JavaScript on the server, already installed |
| API | Express 5 | Small, clear REST routing |
| Database | MongoDB Community 9.0.9 + Mongoose 9 | Document model fits posts, reports and audit snapshots |
| Authentication | `jsonwebtoken`, `bcryptjs`, `dotenv` | JWT bearer tokens, hashed passwords, secrets in `.env` |
| Frontend | Angular 21 (standalone components), TypeScript | Component-based UI, route guards, HTTP interceptor |
| Tests | Vitest 4 + Supertest 7 | Fast API tests against a separate test database |

No Docker is required. MongoDB runs as a local standalone service.

## 3. Project structure

```text
bymap-moderation/
├── .env.example                 # Template for secrets and demo account passwords
├── .gitignore                   # Ignores .env, node_modules, dist, .angular
├── README.md
├── package.json                 # Root convenience scripts
├── server/
│   ├── .env                     # Local secrets (NOT committed)
│   ├── package.json
│   ├── vitest.config.js
│   ├── tests/
│   │   ├── api.test.js          # 10 API tests
│   │   └── helpers.js           # Fixture for the separate test database
│   └── src/
│       ├── index.js             # Server entry point
│       ├── app.js               # Express app (imported by server and tests)
│       ├── seed.js              # Reproducible synthetic data generator
│       ├── config/              # env.js, db.js, check*.js verification scripts
│       ├── models/              # City, Zone, User, Post, Report, AuditLog
│       ├── middleware/          # auth.js, validate.js, query.js, errorHandler.js
│       ├── routes/              # auth, cities, reports, audit, stats
│       ├── services/decision.js # Decision logic and audit creation
│       └── utils/               # jwt.js, tunisTime.js
└── client/
    ├── proxy.conf.json          # Dev proxy: /api -> http://127.0.0.1:3000
    ├── angular.json
    ├── package.json
    └── src/app/
        ├── app.config.ts        # Router + HttpClient with auth interceptor
        ├── app.routes.ts        # Routes and guards
        ├── app.component.*      # Top bar and logout
        ├── core/                # models, AuthService, ApiService, guards, interceptor
        └── features/
            ├── login/
            ├── reports/         # Queue, filters, detail and decision
            ├── audit/           # Admin-only audit log
            └── statistics/      # Daily/city statistics
```

## 4. MongoDB collections and schemas

Database name: `bymap_moderation` (test database: `bymap_moderation_test`).
All collections use Mongoose `timestamps` except `auditlogs`, which has `createdAt` only.

### `cities`
| Field | Type | Constraints |
| --- | --- | --- |
| `name` | String | required, unique, trimmed, max 80 |
| `createdAt`, `updatedAt` | Date | automatic |

### `zones`
| Field | Type | Constraints |
| --- | --- | --- |
| `name` | String | required, trimmed, max 80 |
| `city` | ObjectId → `cities` | required, indexed |
| Unique index | `(city, name)` | one zone name per city |

### `users`
| Field | Type | Constraints |
| --- | --- | --- |
| `name` | String | required, trimmed, max 100 |
| `email` | String | required, unique, lowercase, email format |
| `passwordHash` | String | required, bcrypt hash, `select: false` (hidden by default) |
| `role` | String | `user` \| `moderator` \| `admin`, default `user` |
| `city` | ObjectId → `cities` | required, indexed |
| `status` | String | `active` \| `warned` \| `suspended`, default `active` |

### `posts`
| Field | Type | Constraints |
| --- | --- | --- |
| `title` | String | required, max 140 |
| `text` | String | required, max 2000 |
| `placeName` | String | required, max 120 (every ByMap post is tied to a place) |
| `author` | ObjectId → `users` | required, indexed |
| `city` | ObjectId → `cities` | required, indexed |
| `zone` | ObjectId → `zones` | required |
| `status` | String | `active` \| `removed`, default `active` |

### `reports`
| Field | Type | Constraints |
| --- | --- | --- |
| `post` | ObjectId → `posts` | required |
| `reporter` | ObjectId → `users` | required |
| `city` | ObjectId → `cities` | required, copied from the post for fast filters and stats |
| `reason` | String | `spam` \| `scam` \| `hateful content` \| `other` |
| `description` | String | optional, max 1000 |
| `status` | String | `open` \| `handled`, default `open` |
| `decision` | String | `dismiss` \| `remove_post` \| `warn_author` \| `suspend_author`, default `null` |
| `decisionReason` | String | written reason, default `null`, required when handled |
| `handledBy` | ObjectId → `users` | default `null` |
| `handledAt` | Date | default `null` |

Indexes: `(status, createdAt)`, `(post, status)`, `(reason, status)`, `city`.
The first two support the oldest-first queue and the "close all reports on a post" rule.

### `auditlogs`
| Field | Type | Constraints |
| --- | --- | --- |
| `actor` | ObjectId → `users` | required |
| `actorEmail` | String | required |
| `action` | String | `LOGIN` \| `DISMISS` \| `REMOVE_POST` \| `WARN_AUTHOR` \| `SUSPEND_AUTHOR` |
| `targetType` | String | `session` \| `report` \| `post` \| `user` |
| `targetId` | String | id of the target, empty for `LOGIN` |
| `before` | Mixed | snapshot of the state before the action |
| `after` | Mixed | snapshot of the state after the action |
| `createdAt` | Date | automatic; **no `updatedAt`** |

Append-only: the API has no POST/PUT/PATCH/DELETE route for `/api/audit`, and Mongoose
pre-hooks reject updates and deletes on this model.

## 5. Installation requirements

- Windows (commands below work in `cmd` and PowerShell).
- Node.js 24.14.0 and npm 11.9.0 (the versions used here).
- Angular CLI 21.2.1: `npm install -g @angular/cli@21.2.1` (only if not already installed).
- MongoDB Community 9.0.9 running as a local service on `mongodb://127.0.0.1:27017`.
- Git (optional, for cloning). No Docker needed.

Check your tools:

```bat
node -v
npm -v
ng version
```

Verify MongoDB is listening on port 27017:

```bat
powershell -Command "Test-NetConnection -ComputerName 127.0.0.1 -Port 27017 -InformationLevel Quiet"
```

It should print `True`.

## 6. Step-by-step installation and configuration

If you received the repository as a folder, go to its root. If you clone it later:

```bat
git clone <your-repository-url> bymap-moderation
cd bymap-moderation
```

1. Install backend dependencies:

```bat
npm run install:server
```

2. Install frontend dependencies:

```bat
npm run install:client
```

3. Create your local secret file from the template:

```bat
copy .env.example server\.env
```

4. Open `server\.env` and set real values. Generate a strong `JWT_SECRET`:

```bat
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Paste the result into `JWT_SECRET`. Set `ADMIN_PASSWORD` and `MODERATOR_PASSWORD` to
passwords of your choice. Keep `MONGO_URI` and `MONGO_TEST_URI` as they are:

```text
PORT=3000
MONGO_URI=mongodb://127.0.0.1:27017/bymap_moderation
MONGO_TEST_URI=mongodb://127.0.0.1:27017/bymap_moderation_test
JWT_SECRET=<paste your generated hex string>
JWT_EXPIRES_IN=1d
ADMIN_EMAIL=admin@bymap.tn
ADMIN_PASSWORD=<your admin password>
MODERATOR_EMAIL=moderator@bymap.tn
MODERATOR_PASSWORD=<your moderator password>
```

`server\.env` is ignored by `.gitignore`. Never commit real passwords or keys.

5. Check the database connection:

```bat
npm --prefix server run check:db
```

Expected: `MongoDB connected: bymap_moderation at 127.0.0.1`.

6. Generate the synthetic demo data:

```bat
npm run seed
```

Expected summary: `cities: 3`, `zones: 12`, `users: 50`, `posts: 200`,
`reports: 60 (handled: 27, open: 33)`, `audit entries: 29`.
Run this command again at any time to reset the demo data. It uses a fixed random seed,
so the data is reproducible.

Optional verification scripts:

```bat
npm --prefix server run check:models
npm --prefix server run check:seed
```

## 7. How to start the backend and frontend

Start the API in one terminal:

```bat
cd bymap-moderation
npm run start:server
```

Expected: `ByMap moderation API listening on http://127.0.0.1:3000`.

Start Angular in a second terminal:

```bat
cd bymap-moderation
npm run start:client
```

Open `http://localhost:4200/` in your browser.
Use `localhost`, not `127.0.0.1`, for the Angular dev server. `client/proxy.conf.json`
forwards `/api` requests to `http://127.0.0.1:3000`, so no CORS setup is needed in the browser.

Production build of the frontend:

```bat
npm run build:client
```

Output is written to `client\dist\client`.

## 8. Demo accounts

Both demo staff accounts are created by `npm run seed`. Their emails come from `.env`
(`ADMIN_EMAIL`, `MODERATOR_EMAIL`) and their passwords come from `.env`
(`ADMIN_PASSWORD`, `MODERATOR_PASSWORD`). No password is stored in this repository.

| Account | Email | Role | Permissions |
| --- | --- | --- | --- |
| Demo admin | value of `ADMIN_EMAIL` (default `admin@bymap.tn`) | `admin` | All decisions including suspend; read audit log |
| Demo moderator | value of `MODERATOR_EMAIL` (default `moderator@bymap.tn`) | `moderator` | Dismiss, remove post, warn author; no suspend; no audit log |

The other 48 generated users have unknown random password hashes. They are synthetic report
authors and reporters, not login accounts.

## 9. API endpoints

All responses are JSON. Errors use `{ "error": "message" }`.
Protected routes require `Authorization: Bearer <token>`.

| Method | Path | Permission | Description |
| --- | --- | --- | --- |
| GET | `/api/health` | Public | Health check |
| POST | `/api/auth/login` | Public | Body `{ email, password }`. Returns `{ token, user }` and writes a `LOGIN` audit entry |
| GET | `/api/auth/me` | Authenticated | Returns the current user |
| GET | `/api/cities` | Authenticated | City list for the filter dropdown |
| GET | `/api/reports` | Authenticated | Query: `status`, `reason`, `city`, `page` (default 1), `limit` (default 20, max 100). Oldest first. Returns `{ items, page, limit, total, totalPages }` |
| GET | `/api/reports/:id` | Authenticated | Report detail with its populated post, place, zone, city and author |
| POST | `/api/reports/:id/decision` | `admin`, `moderator` | Body `{ decision, reason }`. Written reason required. See rules below |
| GET | `/api/audit` | `admin` only | Query: `action`, `page`, `limit`. Newest first. No write routes exist |
| GET | `/api/stats` | Authenticated | Query: `days` (1–90, default 30). Daily and per-city counts, average handling time, `Africa/Tunis` dates |

Decision rules (`server/src/services/decision.js`):

- Valid decisions: `dismiss`, `remove_post`, `warn_author`, `suspend_author`.
- `suspend_author` requires `admin`; a moderator gets `403`.
- `reason` must be a non-empty string (max 1000 characters); otherwise `400`.
- A handled report cannot be decided again: `409`.
- One decision on a post closes all open reports on that post. The response includes
  `closedReports` (number of reports closed).
- `remove_post` sets the post status to `removed`. `warn_author` sets an `active` author to
  `warned`. `suspend_author` sets the author to `suspended`. `dismiss` changes no post or author.
- Every decision writes one `AuditLog` entry with `before` and `after` snapshots.

Query parameters are strictly whitelisted (`server/src/middleware/query.js`). Unknown keys,
non-string values and nested operator objects such as `?status[$ne]=handled` are rejected
with `400` to prevent MongoDB query injection.

## 10. Automated tests and how to run them

10 API tests using Vitest and Supertest:

1. Login with bcrypt and JWT; wrong password returns 401.
2. Report list: oldest first, filters, pagination.
3. Report detail includes post and author.
4. Query injection and missing written reason return 400.
5. Permissions: moderator gets 403 on suspend and on `GET /api/audit`; plain user gets 403 on decisions.
6. Admin can suspend an author and the action is audited.
7. One decision closes all open reports on the same post and logs before/after.
8. A second decision on a closed report returns 409.
9. Audit log is append-only through API and Mongoose model.
10. Statistics return `Africa/Tunis` dates and average handling time.

Run them from the server folder:

```bat
cd bymap-moderation\server
npm test
```

Expected: `Test Files 1 passed (1)` and `Tests 10 passed (10)`.

The tests use `MONGO_TEST_URI` (`bymap_moderation_test`), a separate database. A safety check in
`tests/api.test.js` refuses to run if that URI equals `MONGO_URI` or does not contain `test`.
The test fixture is small and deterministic (`tests/helpers.js`); it resets the test database
before each test. Your development database is untouched.

## 11. Security and role permissions

- **Passwords**: bcrypt hashes (`bcryptjs`, cost 10 in the seed). `passwordHash` has
  `select: false`, so it is never included in API responses.
- **Authentication**: JWT signed with `JWT_SECRET` from `.env`, expiry `JWT_EXPIRES_IN` (default
  `1d`). The auth middleware reads the user from MongoDB on each request, so role or status
  changes apply immediately. Suspended accounts are rejected with `403`.
- **Roles**: `admin` and `moderator` are checked in the API (`requireRole` middleware and
  `services/decision.js`), not only in the UI. Moderator cannot suspend or read the audit log.
- **Audit log**: append-only. No update or delete route; Mongoose pre-hooks block `save` on
  existing docs and update/delete queries. Every successful login and every decision is logged
  with actor, action, timestamp and before/after state.
- **Input validation**: enums, email format, identifier checks (`mongoose.isValidObjectId`),
  pagination bounds, and strict query whitelist. Express JSON body is limited to 100 kb.
- **Secrets**: `.env` is in `.gitignore`; `.env.example` contains placeholders only.
- **Frontend**: `auth.guard` protects pages, `adminGuard` protects `/audit`, and
  `auth.interceptor` attaches the Bearer token and clears the session on `401`.

## 12. Known limitations

- **No database transactions**: MongoDB is standalone here. A decision runs several writes
  (`updateMany`, post/author save, audit insert) without a transaction. A crash halfway could
  leave an incomplete record. A replica set with a transaction or an outbox pattern would fix
  this in production.
- **Audit protection level**: append-only is enforced by the API and Mongoose hooks, not by
  MongoDB user permissions. A client with direct database write access could still modify it.
- **Statistics computed in Node**: all reports are loaded and grouped in JavaScript. This is
  simple and correct for the demo dataset (60 reports), but would need a MongoDB aggregation
  with `$dateTrunc` and timezone for large datasets.
- **JWT in `localStorage`**: simple for this local test, but vulnerable to XSS. A production app
  should use secure `HttpOnly` cookies, CSRF protection, rate limiting and HTTPS.
- **Tunis time display**: the Angular `DatePipe` uses fixed `+0100` (Tunisia has no daylight
  saving time); server statistics use `Intl.DateTimeFormat` with `Africa/Tunis`.
- **No Docker Compose**: the environment has MongoDB installed as a local Windows service.
- **Seed reset**: the seed script deletes the `auditlogs` collection directly through the
  MongoDB driver to reset demo data. This code exists only in `seed.js` and `tests/helpers.js`,
  never in an API route.
- **Core only**: no notification campaign, control group, GitHub Actions CI, or demo video.

## 13. Assumptions and sources

**Assumptions**

- "Every action is logged" is implemented for successful logins and moderation decisions, each
  with before and after snapshots. Failed login attempts are not logged.
- A `warn_author` decision does not downgrade an author who is already `suspended`; it only
  changes `active` to `warned`.
- Closing all open reports on a post copies the same decision and reason to each closed report.
- Only staff (`admin` and `moderator`) can decide reports. Regular `user` accounts are not
  given moderation endpoints.
- `Africa/Tunis` is UTC+1 year-round, used for all date grouping and display.

**Sources**

- Official brief: `Test-PFE-ByMap-PRD-01-EN.pdf` (ByMap PFE 2027 selection test, PRD-01).
- Official documentation: Node.js, Express, Mongoose, Angular, `jsonwebtoken`, `bcryptjs`,
  Vitest and Supertest.
- All data is synthetic and generated locally by `server/src/seed.js`. No external dataset,
  personal data, or third-party image asset is used. The favicon comes from Angular CLI
  scaffolding (MIT licence).

## 14. Use of AI

OpenCode (an AI coding assistant harness) and Claude were used during this project. They helped
design the folder structure and MongoDB schemas, write the Express API, the Angular components,
the seed script, the automated tests and this README, and review errors during local runs.
Every command was executed and verified locally on this machine, including the seed, the 10 API
tests, the API checks and the Angular production build. All architectural and technical choices
were reviewed and are explained in this document so they can be justified in the interview.
No real personal data was used; all demo data is synthetic.
