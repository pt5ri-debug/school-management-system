# School Management & Student Affairs System

A bilingual (Arabic and English), multi-branch school management platform for Kindergarten,
Primary, Preparatory, and Secondary stages.

> **Current status: Phase 0 — local-first foundation only.**
> The application is a single Next.js application backed by a local SQLite database. It is
> designed to run on one Windows 11 laptop and serve authorized clients on the school LAN.
> No student, attendance, examination, finance, accounting, portal, or authentication workflows
> are implemented yet. Phase 1 must not start without explicit approval.

## Architecture change

The earlier Phase 0 implementation used a Next.js frontend, a NestJS API, PostgreSQL, and Docker
Compose. That stack has been moved to [`legacy/`](legacy/) and is **not** part of the active build.
The active architecture is local-first:

- one Next.js application with server route handlers;
- one SQLite database file on the school laptop;
- local filesystem storage for attachments;
- Windows start, stop, and backup scripts;
- LAN access through the laptop's private IPv4 address.

Cloud deployment, PostgreSQL, Docker, a separate API process, and synchronization are not
implemented in this profile. The local deployment is a complete standalone installation, not an
offline replica of a cloud system.

## What Phase 0 delivers

- An npm-workspaces TypeScript monorepo with `apps/web` and three shared packages.
- Organization and branch data boundaries in SQLite, with composite tenant keys, foreign-key
  enforcement, and application-level scope checks.
- Arabic and English dictionaries, locale-aware routing, `dir="rtl"` / `dir="ltr"` layouts, and a
  language switcher.
- Multi-currency configuration foundations: ISO 4217 currency reference data, an organization base
  currency, precision and rounding policy, and per-organization enabled currencies. Financial
  transactions and exchange-rate snapshots are deliberately deferred.
- A minimal Prisma schema for `Currency`, `Organization`, `OrganizationCurrency`, `Branch`,
  `BranchStage`, `AcademicYear`, `Attachment`, and `AuditLog`.
- Local document upload and retrieval with MIME/size validation, SHA-256 metadata, tenant scoping,
  and an append-only audit event. Files are stored outside `public/`.
- Liveness and readiness health routes, a status route, and automated smoke/integration tests.
- A SQLite online backup script with integrity verification, a manifest, upload copying, and
  retention cleanup.
- Windows batch entry points for start, stop, and backup.
- A least-privilege GitHub Actions workflow for install, lint, typecheck, tests, concurrency check,
  and build.
- A reproducible synthetic SQLite workload harness for 10, 15, and 20 concurrent sessions. It is a
  database-level benchmark, not an authenticated application load test; see
  [docs/testing/concurrency-load-tests.md](docs/testing/concurrency-load-tests.md).
- Documentation for architecture, requirements, deployment, data-model decisions, testing, and the
  roadmap.

## Technology stack

| Area            | Choice                                  | Pinned version            |
| --------------- | --------------------------------------- | ------------------------- |
| Runtime         | Node.js                                 | 24.x in CI                |
| Package manager | npm workspaces                          | npm 12 locally            |
| Language        | TypeScript                              | 5.9.3                     |
| Application     | Next.js App Router, React, Tailwind CSS | 16.5.0, 19.3.1, 4.3.5     |
| Server routes   | Next.js Route Handlers                  | 16.5.0                    |
| Database        | SQLite                                  | via better-sqlite3 12.6.0 |
| ORM             | Prisma Client and Prisma Migrate        | 7.10.1                    |
| SQLite adapter  | `@prisma/adapter-better-sqlite3`        | 7.10.1                    |
| Validation      | Zod                                     | 4.6.7                     |
| Unit tests      | Vitest                                  | 5.1.2                     |
| Lint/format     | ESLint flat config, Prettier            | 10.16.0, 3.10.2           |

Prisma 7 requires a driver adapter; this repository uses the SQLite adapter. The generated Prisma
client is emitted to `apps/web/src/generated/prisma` and is ignored by Git.

Prisma 7.10.1 transitively pins `effect@3.20.0`, which has a ReDoS advisory. The root workspace
pins `effect@3.22.6` and adds a nested override for `@prisma/config`; `npm audit` is clean. Re-check
this override when Prisma is upgraded.

`npm ci` may print a deprecation warning for `prebuild-install`. It is a transitive dependency used
by `better-sqlite3` to fetch a prebuilt binary, not a direct dependency. The project does not use
deprecated or experimental packages directly.

## Repository layout

```text
.
├── apps
│   └── web                  # Next.js app, route handlers, Prisma schema, local scripts
│       ├── app              # App Router pages and API routes
│       ├── components       # Small UI components
│       ├── lib              # Database, storage, audit, status and environment helpers
│       ├── load-test        # Synthetic 10/15/20-session SQLite workload harness
│       ├── prisma           # SQLite schema and migration
│       ├── scripts          # Backup, verification and concurrency checks
│       └── tests            # Vitest route and SQLite integration tests
├── packages
│   ├── i18n                 # Arabic/English dictionaries, locale and direction helpers
│   ├── shared               # Domain types, school stages, money and tenant helpers
│   └── validation           # Shared Zod schemas
├── scripts/windows          # PowerShell start, stop and backup helpers
├── docs                     # Architecture, requirements, deployment, data model, roadmap
├── legacy                   # Archived PostgreSQL/NestJS/Docker stack; not built
├── .github/workflows/ci.yml
├── .env.example
├── AGENTS.md
├── Start-School-System.bat
├── Stop-School-System.bat
├── Backup-School-Data.bat
└── README.md
```

## Prerequisites

- Windows 11 for the intended deployment target (development can also run on Linux/macOS).
- Node.js **22.12 or newer** (Node 24 is used in CI).
- npm **10 or newer** (npm 12 is used locally).
- A local folder where the school database and attachments can be stored.
- No PostgreSQL server, Docker installation, or internet connection is required.

`better-sqlite3` ships prebuilt binaries for common Windows/Node combinations. If npm cannot find a
prebuilt binary, install the Microsoft C++ build tools and Python, then run `npm rebuild
better-sqlite3`. The repository's root `package.json` contains an npm `allowScripts` entry so the
native install script can run.

## Setup

1. Install dependencies:

   ```bash
   npm ci
   ```

2. Create the local environment file:

   ```bash
   copy .env.example .env
   ```

   The defaults store the database at `apps/web/data/school.db`, attachments at
   `apps/web/data/uploads`, and backups at `apps/web/backups`. Change `DATABASE_URL` if the school
   data must live on another drive. Use forward slashes in Windows paths, for example
   `DATABASE_URL=file:D:/SchoolData/school.db`.

   Do not add `NODE_ENV` to `.env`. The build and local-start scripts set `NODE_ENV=production`
   explicitly with `cross-env`, so a stale shell value does not break `next build`.

3. Generate the Prisma client and apply the committed migration:

   ```bash
   npm run db:setup
   ```

4. Start development mode:

   ```bash
   npm run dev
   ```

   Open <http://localhost:3000>. The locale routes are `/ar` and `/en`.

## Production build and local start

```bash
npm run build
npm run start
```

`npm run start` runs `next start --hostname 0.0.0.0 --port 3000`, so the laptop listens on its LAN
interfaces. The database must be migrated with `npm run prisma:migrate:deploy` after a fresh
checkout and after pulling a migration. `npm run db:setup` performs both generation and migration.

### Windows daily use

After the first successful `npm ci`, `npm run build`, and `npm run db:setup`:

- Double-click `Start-School-System.bat` to check dependencies, apply pending migrations, start the
  hidden server, wait for port 3000, and print the local and LAN URLs.
- Double-click `Stop-School-System.bat` to stop the managed server process. It does not delete data.
- Double-click `Backup-School-Data.bat` to create a verified online backup while the application is
  running.

The start script writes logs to `logs/server.out.log` and `logs/server.err.log` and a PID file to
`.run/server.pid`. Do not expose port 3000 to the public internet.

## Health and status routes

| Route                     | Purpose                                                                     |
| ------------------------- | --------------------------------------------------------------------------- |
| `/api/health`             | Liveness response used by smoke tests.                                      |
| `/api/health/live`        | Liveness response without a database query.                                 |
| `/api/health/ready`       | Readiness; returns 200 only when a real SQLite query succeeds, else 503.    |
| `/api/v1/status`          | Application phase, local-lan profile, locales, and capabilities.            |
| `/api/v1/attachments`     | `POST` multipart upload with `organizationId`, optional `branchId`, `file`. |
| `/api/v1/attachments/:id` | `GET` with `organizationId` and optional `branchId` query parameters.       |

## Environment variables

| Variable                | Required | Default                 | Notes                                                                                    |
| ----------------------- | -------- | ----------------------- | ---------------------------------------------------------------------------------------- |
| `DATABASE_URL`          | No       | `file:./data/school.db` | SQLite URL. Relative paths resolve from `apps/web/`.                                     |
| `UPLOAD_DIR`            | No       | `data/uploads`          | Attachment folder. Relative paths resolve from `apps/web/`. Must stay outside `public/`. |
| `MAX_UPLOAD_BYTES`      | No       | `10485760`              | Per-file upload limit.                                                                   |
| `BACKUP_DIR`            | No       | `backups`               | Backup destination. Relative paths resolve from `apps/web/`.                             |
| `BACKUP_RETENTION_DAYS` | No       | `14`                    | Backup folders older than this are removed after a successful backup.                    |

Never commit `.env`, database files, uploads, backups, or real school data. They are covered by
`.gitignore`.

## Tests and checks

```bash
npm run format:check
npm run lint
npm run typecheck
npm run test
npm run test:sqlite
npm run test:concurrency
npm run test:load -- --users 10,15,20 --iterations 1000
npm run build
```

`npm run test` runs the shared package tests and the web route/SQLite integration tests. The SQLite
integration test applies the real migration to a temporary database and covers foreign keys, tenant
scoping, attachments, audit events, busy retry behavior, and backup verification.
`npm run test:concurrency` runs four separate processes writing to one WAL-mode SQLite database.
`npm run test:load` runs the synthetic mixed-workload harness and writes a JSON report when
`--report` is supplied.

### Concurrency and capacity validation

The target deployment is one Windows 11 laptop serving 10–20 active LAN browsers. The application
uses SQLite WAL, a 5-second busy timeout, short transactions, and an application-level retry helper
for `SQLITE_BUSY` / `SQLITE_LOCKED`. The synthetic harness uses `BEGIN IMMEDIATE` for its
read-then-write transactions; future production modules must do the same.

A synthetic benchmark was run on 2026-12-06 with 10, 15, and 20 worker sessions, 1,000 operations
per session, and a 65% write mix covering student searches, student updates, attendance upserts,
invoice creation, payment recording, financial report reads, and document uploads. Results on the
execution host (4 vCPU AMD EPYC, 15.6 GiB RAM, Linux) were:

| Sessions | Operations | Duration | p95   | p99    | Errors | Lost updates | Duplicate invoices/payments | Backup + restore |
| -------- | ---------- | -------- | ----- | ------ | ------ | ------------ | --------------------------- | ---------------- |
| 10       | 10,000     | 1.83 s   | 3.5ms | 19.3ms | 0      | 0            | 0 / 0                       | Passed           |
| 15       | 15,000     | 2.76 s   | 4.3ms | 34.0ms | 0      | 0            | 0 / 0                       | Passed           |
| 20       | 20,000     | 3.58 s   | 5.8ms | 37.6ms | 0      | 0            | 0 / 0                       | Passed           |

This is **database-level synthetic evidence**, not proof that the future authenticated student and
finance application will meet the target. Authentication and those business modules are not
implemented in Phase 0. The full methodology, raw evidence, and limitations are in
[docs/testing/concurrency-load-tests.md](docs/testing/concurrency-load-tests.md).

## Backup and restore

Create a backup:

```bash
npm run backup
```

The script uses the SQLite online backup API, checkpoints WAL into a standalone `school.db`
without sidecar files, copies the uploads folder, writes a `manifest.json` with a SHA-256 hash and
file counts, runs `integrity_check`, verifies the copy, and prunes old backup folders according to
`BACKUP_RETENTION_DAYS`. Verify the latest backup or a specific folder:

```bash
npm run verify:backup
npm run verify:backup -- backups/20261206-134500
```

To restore, stop the application, copy the backup's `school.db` over the configured database path,
copy the backup's `uploads/` over the configured upload folder, and restart. Keep the old database
until the restored copy has been verified. Backups are local files; copy them to a separate drive
according to the school's retention policy.

## Database recommendation

SQLite is the recommended database for the current 10–20-user local-LAN profile, subject to the
Phase 1 application-level tests below. The synthetic WAL benchmark passed with zero errors, lost
updates, duplicate financial rows, or tenant-scope violations. PostgreSQL is not justified yet; it
should be evaluated only if the authenticated application workload fails on the target Windows
laptop or if the deployment grows beyond a single application instance.

Before school deployment, repeat the workload test on the target laptop with the real authenticated
student, attendance, invoice, payment, report, and upload endpoints. Until that test passes, the
system is **not** declared school-ready.

## Deployment profile

This repository implements the **local-only / LAN** profile: one Windows laptop runs the
application and stores the data; other school devices use a browser over the private network.
There is no cloud deployment in this profile, no Docker Compose, no separate API service, no
multi-primary replication, and no automatic bidirectional synchronization. A local installation is
not an offline-first client that syncs later; it is the system of record for that installation.

A future cloud or multi-site synchronization design requires a separate approved phase. Do not
describe or implement synchronization before that design exists.

## Security and current limitations

- **No authentication or authorization is implemented yet.** Anyone who can reach port 3000 on the
  LAN can use the available routes. Restrict access to a trusted private network and implement
  Task 004 before real school data is entered.
- The attachment routes validate organization and branch identifiers, but they do not identify a
  user. This is a Phase 0 foundation, not a production access-control model.
- No student health data, special-category data, or other sensitive personal data is stored in
  Phase 0. Only organization/branch configuration, currency configuration, academic years,
  attachment metadata, and audit events are modeled.
- Do not commit secrets. Do not put the database, uploads, or backups in a web-served directory.
- School-specific legal, grading, tax, and accounting rules are intentionally not invented; see
  `docs/database/data-model-decisions.md`.

## Documentation

- [Architecture](docs/architecture/architecture.md)
- [Requirements](docs/requirements/requirements.md)
- [Deployment strategy](docs/architecture/deployment-strategy.md)
- [Data-model decisions](docs/database/data-model-decisions.md)
- [Concurrency and load-test evidence](docs/testing/concurrency-load-tests.md)
- [Implementation roadmap](docs/roadmap/implementation-phases.md)
- [Agent instructions](AGENTS.md)
