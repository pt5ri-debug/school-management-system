# School Management & Student Affairs System

A bilingual (Arabic and English), multi-branch school management platform for Kindergarten,
Primary, Preparatory, and Secondary stages.

> **Current status: Phase 0 — local-first foundation only.**
> The application is a single Next.js application backed by a local SQLite database. It is
> designed to run on one Windows 11 laptop. It binds to loopback by default; LAN binding requires
> an explicit opt-in and is not safe for real use until authentication is implemented and verified.
> No student, attendance, examination, finance, accounting, portal, or authentication workflows
> are implemented yet. Phase 1 must not start without explicit approval.

## Architecture change

The earlier Phase 0 implementation used a Next.js frontend, a NestJS API, PostgreSQL, and Docker
Compose. That stack has been moved to [`legacy/`](legacy/) and is **not** part of the active build.
The active architecture is local-first:

- one Next.js application with server route handlers;
- one SQLite database file on the school laptop;
- local filesystem storage for attachments;
- configurable `HOST` and `PORT` with a local-only default;
- a recommended `SchoolData/` layout for database, documents, backups, and logs;
- Windows start, stop, and backup scripts;
- opt-in LAN binding through the laptop's private IPv4 address, blocked by default until
  authentication exists.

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
  currency, precision and rounding policy, per-organization enabled currencies, and historical
  exact exchange-rate configuration. Financial transactions and transaction-level snapshots are
  deliberately deferred.
- A minimal Prisma schema for `Currency`, `Organization`, `OrganizationCurrency`, `Branch`,
  `BranchStage`, `AcademicYear`, `ExchangeRate`, `Attachment`, and `AuditLog`.
- Local document upload and retrieval with MIME/size validation, SHA-256 metadata, tenant scoping,
  and an append-only audit event. Files are stored outside `public/`.
- Liveness and readiness health routes, a status route, and automated smoke/integration tests.
- A SQLite online backup script with integrity verification, a manifest, upload copying, and
  retention cleanup, plus a guarded restore script with a pre-restore safety backup.
- Windows batch entry points for start, stop, backup, and restore; optional daily Task Scheduler
  backup.
- Configurable host/port binding and an explicit unauthenticated-LAN guard.
- A least-privilege GitHub Actions workflow for install, lint, typecheck, tests, concurrency check,
  and build.
- A reproducible synthetic SQLite workload harness for 10, 15, and 20 concurrent sessions. It is a
  database-level benchmark, not an authenticated application load test; see
  [docs/testing/concurrency-test-results.md](docs/testing/concurrency-test-results.md) and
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
├── scripts/windows          # PowerShell start, stop, backup and optional firewall helpers
├── docs                     # Architecture, requirements, deployment, operations, data model, roadmap
├── SchoolData               # Created locally; ignored by Git (database, documents, backups, logs)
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
- Node.js **22.12 through 25** (Node 24 LTS is recommended and used in CI). Node 26 is currently
  unsupported by the pinned `better-sqlite3@12.6.0` native module.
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

   The example stores data in a single `SchoolData/` folder at the repository root:
   `SchoolData/database/school.db`, `SchoolData/documents`, `SchoolData/backups`, and
   `SchoolData/logs`. Change the paths if the school data must live on another drive. Use forward
   slashes in Windows paths, for example `DATABASE_URL=file:D:/SchoolData/database/school.db`.

   Existing installations that still use `apps/web/data` can keep their current `.env` paths. Do
   not move a live database without stopping the application and taking a verified backup first.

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

   Open <http://localhost:3000>. The locale routes are `/ar` and `/en`. `npm run dev` binds to
   `127.0.0.1` by default and does not expose the unauthenticated app to the LAN.

## Production build and local start

```bash
npm run build
npm run start
```

`npm run start` launches Next.js through `apps/web/scripts/run-next.mjs`, honoring `HOST` and
`PORT`. The default is `HOST=127.0.0.1` and `PORT=3000`, so the app is local-only. LAN binding is
refused unless `ALLOW_UNAUTHENTICATED_LAN=true` is explicitly set. The database must be migrated
with `npm run prisma:migrate:deploy` after a fresh checkout and after pulling a migration.
`npm run db:setup` performs both generation and migration.

### Windows daily use

After the first successful `npm ci`, `npm run build`, and `npm run db:setup`:

- Double-click `Start-School-System.bat` to check dependencies, apply pending migrations, start the
  hidden server, wait for the configured port, and print the local URL. It refuses a non-loopback
  `HOST` unless `ALLOW_UNAUTHENTICATED_LAN=true`; LAN mode is for isolated testing only until
  authentication is implemented.
- Double-click `Stop-School-System.bat` to stop the managed server process. It does not delete data.
- Double-click `Backup-School-Data.bat` to create a verified online backup while the application is
  running.

The start script writes logs to `LOG_DIR` (`SchoolData/logs` by default) and a PID file to
`.run/server.pid`. Do not expose the application port to the public internet. The opt-in
private-LAN firewall helper is documented in
[docs/deployment/lan-configuration.md](docs/deployment/lan-configuration.md); it is not run
automatically.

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

| Variable                    | Required | Default                                    | Notes                                                                                    |
| --------------------------- | -------- | ------------------------------------------ | ---------------------------------------------------------------------------------------- |
| `HOST`                      | No       | `127.0.0.1`                                | Bind address. Non-loopback values require `ALLOW_UNAUTHENTICATED_LAN=true`.              |
| `PORT`                      | No       | `3000`                                     | Application port, 1–65535.                                                               |
| `ALLOW_UNAUTHENTICATED_LAN` | No       | `false`                                    | Explicit pre-authentication LAN test override. Never use for real school data.           |
| `DATABASE_URL`              | No       | `file:../../SchoolData/database/school.db` | SQLite URL. Relative paths resolve from `apps/web/`.                                     |
| `UPLOAD_DIR`                | No       | `../../SchoolData/documents`               | Attachment folder. Relative paths resolve from `apps/web/`. Must stay outside `public/`. |
| `MAX_UPLOAD_BYTES`          | No       | `10485760`                                 | Per-file upload limit.                                                                   |
| `BACKUP_DIR`                | No       | `../../SchoolData/backups`                 | Backup destination. Relative paths resolve from `apps/web/`.                             |
| `BACKUP_RETENTION_DAYS`     | No       | `14`                                       | Backup folders older than this are removed after a successful backup.                    |
| `LOG_DIR`                   | No       | `../../SchoolData/logs`                    | Windows start-script log destination.                                                    |

Never commit `.env`, database files, uploads, backups, or real school data. They are covered by
`.gitignore`.

## Tests and checks

```bash
npm run format:check
npm run lint
npm run typecheck
npm run prisma:validate
npm run test
npm run test:sqlite
npm run test:concurrency
npm run test:load -- --users 10,15,20 --iterations 1000
npm run build
```

`npm run test` runs the shared package tests and the web route/SQLite integration tests. The SQLite
integration tests apply every real migration to temporary databases and cover foreign keys, tenant
and branch scoping, academic-year invariants, exact exchange-rate checks, audit immutability,
migration preservation, transaction rollback, busy retry, and backup/restore integrity.
`npm run test:concurrency` runs four separate processes writing to one WAL-mode SQLite database.
`npm run test:load` runs the synthetic mixed-workload harness and writes a JSON report when
`--report` is supplied.

### Concurrency and capacity validation

The target deployment is one Windows 11 laptop serving 10–20 active LAN browsers **after
authentication is implemented**. The application uses SQLite WAL, a 5-second busy timeout, short
transactions, and an application-level retry helper
for `SQLITE_BUSY` / `SQLITE_LOCKED`. The synthetic harness uses `BEGIN IMMEDIATE` for its
read-then-write transactions; future production modules must do the same.

A synthetic benchmark was run on 2026-12-06 with 10, 15, and 20 worker sessions, 1,000 operations
per session, and a 65% write mix covering student searches, student updates, attendance upserts,
invoice creation, payment recording, financial report reads, and document uploads. Results on the
execution host (4 vCPU AMD EPYC, 15.6 GiB RAM, Linux) were:

| Sessions | Operations | Duration | p95   | p99    | Errors | Lost updates | Duplicate invoices/payments | Backup + restore |
| -------- | ---------- | -------- | ----- | ------ | ------ | ------------ | --------------------------- | ---------------- |
| 10       | 10,000     | 1.84 s   | 3.7ms | 18.7ms | 0      | 0            | 0 / 0                       | Passed           |
| 15       | 15,000     | 2.76 s   | 4.5ms | 34.0ms | 0      | 0            | 0 / 0                       | Passed           |
| 20       | 20,000     | 3.72 s   | 8.4ms | 53.9ms | 0      | 0            | 0 / 0                       | Passed           |

This is **database-level synthetic evidence**, not proof that the future authenticated student and
finance application will meet the target. Authentication and those business modules are not
implemented in Phase 0. The full methodology, raw evidence, and limitations are in
[docs/testing/concurrency-test-results.md](docs/testing/concurrency-test-results.md) and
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

To restore, stop the application and run the guarded restore script:

```bash
npm run restore -- --backup SchoolData/backups/20261206-134500 --confirm RESTORE
```

The script verifies the backup, creates a safety backup of current data, requires explicit
confirmation, restores the database and uploads, and verifies the restored database. On Windows,
`Restore-School-Data.bat` prompts for the same confirmation. Keep the safety backup and
`.replaced-*` files until the restored copy has been verified. Backups are local files; copy them to
a separate drive according to the school's retention policy. See
[docs/operations/database-restore.md](docs/operations/database-restore.md) and
[docs/operations/backup-policy.md](docs/operations/backup-policy.md).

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

This repository implements the **local-first** profile: one Windows laptop runs the application
and stores the data. The default bind is loopback-only. The architecture can bind to a private LAN
address, but unauthenticated LAN exposure is blocked by default and must not be enabled for real
school data until authentication and authorization are implemented and verified. There is no cloud
deployment, Docker Compose, separate API service, multi-primary replication, or automatic
bidirectional synchronization. A local installation is not an offline-first client that syncs
later; it is the system of record for that installation.

A future cloud or multi-site synchronization design requires a separate approved phase. Do not
describe or implement synchronization before that design exists.

## Security and current limitations

- **No authentication or authorization is implemented yet.** The default bind is `127.0.0.1`.
  LAN binding is refused unless `ALLOW_UNAUTHENTICATED_LAN=true`; do not enable it for real school
  data. Implement Task 004 before LAN use.
- The attachment routes validate organization and branch identifiers, but they do not identify a
  user. This is a Phase 0 foundation, not a production access-control model.
- No student health data, special-category data, or other sensitive personal data is stored in
  Phase 0. Only organization/branch configuration, currency configuration, academic years,
  attachment metadata, and audit events are modeled.
- Do not commit secrets. Do not put the database, uploads, or backups in a web-served directory.
- School-specific legal, grading, tax, and accounting rules are intentionally not invented; see
  `docs/database/data-model-decisions.md`.

## Documentation

- [Local-first architecture](docs/architecture/local-first-architecture.md)
- [Architecture migration](docs/architecture/architecture-migration.md)
- [Architecture](docs/architecture/architecture.md)
- [Requirements](docs/requirements/requirements.md)
- [Deployment strategy](docs/architecture/deployment-strategy.md)
- [Final database decision](docs/database/final-database-decision.md)
- [Database selection](docs/database/database-selection.md)
- [Schema overview](docs/database/schema-overview.md)
- [Data dictionary](docs/database/data-dictionary.md)
- [Constraints and indexes](docs/database/constraints-and-indexes.md)
- [Multi-currency integrity](docs/database/multi-currency-data-integrity.md)
- [Migration strategy](docs/database/migration-strategy.md)
- [Data-model decisions](docs/database/data-model-decisions.md)
- [Windows installation](docs/deployment/windows-installation.md)
- [LAN configuration](docs/deployment/lan-configuration.md)
- [Backup policy](docs/operations/backup-policy.md)
- [Database restore](docs/operations/database-restore.md)
- [Backup and restore](docs/operations/backup-and-restore.md)
- [Startup and shutdown](docs/operations/startup-and-shutdown.md)
- [Database integrity test plan](docs/testing/database-integrity-test-plan.md)
- [Concurrency test plan](docs/testing/concurrency-test-plan.md)
- [Concurrency and load-test evidence](docs/testing/concurrency-load-tests.md)
- [Task 006 concurrency results](docs/testing/concurrency-test-results.md)
- [Implementation roadmap](docs/roadmap/implementation-phases.md)
- [Agent instructions](AGENTS.md)
