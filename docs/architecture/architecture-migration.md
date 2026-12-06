# Architecture Migration

## 1. Verified baseline

- Baseline branch: `main`
- Baseline commit at assessment: `6803e78`
- Baseline state: clean working tree
- Task branch: `task-local-architecture-simplification`

The repository was inspected before changes. The active application was already local-first; this
task preserves that implementation and fills configuration, safety, Windows-operation, and
documentation gaps.

## 2. Previous stack

The earlier implementation used:

- a Next.js web application;
- a separate NestJS REST API;
- PostgreSQL through Prisma;
- Docker Compose for PostgreSQL, migration, API, and web containers;
- a separate API port and CORS configuration.

That stack is archived under `legacy/` and is not part of the active npm workspaces, build, tests,
CI, or deployment. The legacy Compose file contains PostgreSQL and the two application services; it
does not contain Redis.

## 3. Current stack

| Concern            | Current decision                                             |
| ------------------ | ------------------------------------------------------------ |
| UI and server API  | One Next.js App Router application                           |
| Backend operations | Next.js route handlers and server modules                    |
| Database           | SQLite through Prisma 7 and `@prisma/adapter-better-sqlite3` |
| Local files        | Filesystem under `UPLOAD_DIR`                                |
| Backups            | SQLite online backup API plus upload copy and manifest       |
| Deployment         | One Windows 11 laptop, optional private LAN                  |
| Containers         | Not used in the active runtime                               |
| Redis/queues       | Not used; no Phase 0 need                                    |
| Cloud              | Not used                                                     |
| Synchronization    | Not implemented                                              |

## 4. What was preserved

- The npm-workspaces monorepo.
- `packages/shared`, `packages/i18n`, and `packages/validation`.
- Arabic and English dictionaries and RTL/LTR routing.
- Organization, branch, academic-year, currency, attachment, and audit foundations.
- Health and readiness routes.
- Local attachment storage and audit events.
- SQLite migration, tests, backup, and concurrency evidence.
- The archived legacy stack for reference.

## 5. What changed in this task

- Added a cross-platform Next.js launcher that honors `HOST` and `PORT`.
- Changed the default bind from `0.0.0.0` to `127.0.0.1`.
- Added an explicit `ALLOW_UNAUTHENTICATED_LAN` guard. Non-loopback binding is refused unless the
  operator deliberately opts in.
- Updated the Windows start/stop scripts to read the configured port, host, and log directory.
- Added a private-profile, LocalSubnet-only firewall helper that requires explicit acknowledgement.
- Added the recommended `SchoolData/` layout to `.env.example` and the code defaults.
- Added Task 005 architecture, database, deployment, operations, and testing documents.
- Corrected the UI/status wording that previously implied LAN readiness.

## 6. What was removed

No working application code was deleted. No active dependency was removed in this task because the
active tree no longer contains the NestJS, PostgreSQL, Docker, or Redis dependencies. The legacy
stack remains archived and excluded from the active workspaces.

## 7. Task 003 traceability

No branch, commit, or file identifies a distinct "Task 003" implementation. The local-first
replacement is present in commit `8b26395` ("Phase 0: local-first bilingual school foundation") and
was verified by the active code and tests. The absence of a Task 003 marker is a documentation
traceability gap, not evidence that the replacement is missing.

## 8. Verification requirement

Do not delete `legacy/` until the active local-first application has passed the required checks and
the school has accepted the deployment. The current replacement is verified by the checks in the
final Task 005 report; Windows-only and physical-LAN checks remain pending.

## 9. Rollback

If the local-first application cannot meet the approved workload:

1. Stop the application and preserve the SQLite database and uploads.
2. Export or migrate the data using an approved procedure.
3. Evaluate a simple locally installed PostgreSQL deployment.
4. Do not restore the old Docker/NestJS stack without an explicit architecture decision.

The legacy files are reference material, not a supported rollback path.
