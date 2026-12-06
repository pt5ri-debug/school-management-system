# Local-First Architecture

## 1. Status

Implemented in the active application. This document describes the current code, not a future
target.

The system is a single Next.js application for one Windows 11 laptop. It uses a local SQLite
database and local files, with no cloud service, no separate API process, and no Docker runtime.
LAN binding is supported by configuration. Task 007 adds local authentication and permission-based
authorization; plain HTTP is not transport-encrypted.

## 2. Principles

1. **One application process.** Next.js serves the UI and the server-side API route handlers.
2. **One local system of record.** SQLite and uploaded files live on the school laptop.
3. **No hidden infrastructure.** No PostgreSQL server, Docker, Redis, queue, microservice, or
   external authentication service is required.
4. **Explicit security boundary.** Organization and branch scoping are enforced in the schema and
   application code. Authentication, server-side sessions, CSRF, and RBAC are implemented.
5. **Safe default.** The server binds to `127.0.0.1`. A non-loopback bind is an explicit operator
   choice for a trusted private network; HTTP does not encrypt traffic.
6. **Reversible migration.** The previous stack remains archived under `legacy/` for reference.

## 3. Runtime components

```text
Windows 11 laptop
┌──────────────────────────────────────────────────────────────┐
│ Next.js application (one process)                            │
│  ├─ App Router pages: /ar, /en, RTL/LTR                      │
│  ├─ Route handlers: /api/health/*, /api/v1/status,           │
│  │                  /api/v1/auth/*, /api/v1/admin/*,         │
│  │                  /api/v1/attachments                      │
│  ├─ Prisma Client + better-sqlite3 adapter                   │
│  └─ Local filesystem storage                                 │
│                                                              │
│ SchoolData/                                                  │
│  ├─ database/school.db          SQLite, WAL mode             │
│  ├─ documents/                  attachments, outside public  │
│  ├─ backups/                    verified online backups      │
│  └─ logs/                       server stdout/stderr         │
└──────────────────────────────────────────────────────────────┘
             ▲
             │ private LAN, authenticated
             │
      School browsers
```

## 4. Request flow

1. A browser requests an Arabic or English route.
2. Next.js middleware selects the locale and preserves it in a cookie.
3. Server components and route handlers use Prisma through the SQLite driver adapter.
4. Tenant-owned queries include `organization_id`; branch-scoped records also include
   `branch_id`.
5. Attachments are written under `UPLOAD_DIR`, with metadata and an audit event committed in one
   short Prisma transaction.
6. Readiness returns success only when a real SQLite query succeeds.

## 5. Local data layout

The recommended layout is:

```text
SchoolData/
├── database/
│   └── school.db
├── documents/
├── backups/
└── logs/
```

Relative paths in `.env` are resolved from `apps/web/`. Therefore:

```dotenv
DATABASE_URL=file:../../SchoolData/database/school.db
UPLOAD_DIR=../../SchoolData/documents
BACKUP_DIR=../../SchoolData/backups
LOG_DIR=../../SchoolData/logs
```

`SchoolData/` is ignored by Git. It must not be placed under `apps/web/public/` or any other
web-served directory. Existing installations that still use `apps/web/data` may keep their paths;
moving data requires stopping the application and taking a verified backup first.

## 6. Network configuration

`apps/web/scripts/run-next.mjs` reads `HOST` and `PORT` from the root `.env` (and optionally
`apps/web/.env`) and starts Next.js with those values.

| Setting                 | Default     | Meaning                                                 |
| ----------------------- | ----------- | ------------------------------------------------------- |
| `HOST`                  | `127.0.0.1` | Loopback-only local access.                             |
| `PORT`                  | `3000`      | Application port.                                       |
| `APP_ORIGIN`            | empty       | Optional exact origin for unsafe-request origin checks. |
| `SESSION_COOKIE_SECURE` | `false`     | Set true only when serving over HTTPS.                  |

A non-loopback `HOST` serves the authenticated application on the chosen interface. Use a trusted
private network; plain HTTP is not encrypted. See
[LAN security](../security/lan-security.md) and [LAN configuration](../deployment/lan-configuration.md).

## 7. Database and concurrency

- SQLite in WAL mode.
- Foreign-key enforcement is enabled.
- A 5-second production busy timeout is configured; the synthetic harness uses 10 seconds.
- Short write transactions; `BEGIN IMMEDIATE` for read-then-write work in the harness and future
  business modules.
- `lib/sqlite-retry.ts` retries known `SQLITE_BUSY` / `SQLITE_LOCKED` errors with bounded backoff.
- One application writer instance is assumed. Horizontal multi-writer scaling is out of scope.

The 10/15/20-session synthetic evidence is in
[concurrency-load-tests.md](../testing/concurrency-load-tests.md). It is database-level evidence,
not an authenticated application load test.

## 8. Preserved domain boundaries

The schema preserves the approved foundation requirements:

- one organization tenant root;
- multiple branches per organization;
- Kindergarten, Primary, Preparatory, and Secondary stages;
- Arabic/English dictionaries and RTL/LTR layouts;
- ISO 4217 currency configuration, precision, and rounding policy;
- organization/branch-scoped attachments and audit events;
- local users, organization-scoped roles, permissions, branch access, server-side sessions, login
  attempts, and password-reset tokens.

Student, guardian, staff, attendance, examination, finance, accounting, payroll, and portal
workflows are not implemented in Phase 0. Their future authorization and business rules must be
designed and approved rather than invented here.

## 9. Explicit non-goals

- Cloud hosting or a cloud deployment profile.
- Docker/Compose in the active runtime.
- PostgreSQL, Redis, queues, or a separate NestJS API.
- Dual-primary replication or automatic bidirectional synchronization.
- Offline-first browser clients.
- Public-internet exposure.
- Multi-site active/active operation.

A local installation is standalone. It is not an offline replica that synchronizes later.

## 10. Related documents

- [Architecture migration](architecture-migration.md)
- [Database selection](../database/database-selection.md)
- [Windows installation](../deployment/windows-installation.md)
- [LAN configuration](../deployment/lan-configuration.md)
- [Startup and shutdown](../operations/startup-and-shutdown.md)
- [Backup and restore](../operations/backup-and-restore.md)
