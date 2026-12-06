# Requirements

## 1. Purpose and scope

This document defines Phase 0 of a bilingual school management and student affairs system. Phase 0
establishes a safe local-first foundation. It does **not** implement student, attendance,
examination, finance, accounting, HR, payroll, or portal workflows.

The system serves Kindergarten, Primary, Preparatory, and Secondary stages across multiple branches
of one school organization. Arabic and English are first-class languages from day one.

## 2. Deployment requirements

- **Primary target:** one Windows 11 laptop runs the application and stores the system of record.
- **LAN access:** authorized school devices use a browser over the private network.
- **No internet dependency:** the application must start and operate without a cloud service.
- **No Docker requirement:** the local-first profile does not use Docker Compose.
- **No separate API server:** Next.js route handlers provide the HTTP API.
- **No synchronization:** cloud and local installations are not synchronized. Do not claim
  offline-first operation or bidirectional sync.
- **Portable data:** SQLite database, uploads, and backups live in configurable local folders.
- **One writer instance:** the architecture assumes a single application instance owns the SQLite
  database. It does not support horizontally scaled writers.

## 3. Functional requirements — Phase 0

### 3.1 Foundation

| ID    | Requirement                        | Acceptance                                                                                                                                                       |
| ----- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-001 | npm-workspaces TypeScript monorepo | Root `package.json` defines `packages/*` and `apps/web`; shared packages build before the app.                                                                   |
| F-002 | Single local application           | `apps/web` starts with `npm run dev` or `npm run start`; no separate API process is required.                                                                    |
| F-003 | Health endpoints                   | `/api/health`, `/api/health/live`, `/api/health/ready`, `/api/v1/status` respond with JSON. Readiness returns 503 when SQLite is unreachable.                    |
| F-004 | Smoke and integration tests        | Tests cover health routes, SQLite foreign keys, tenant scoping, attachments, audit, backup, and concurrency.                                                     |
| F-005 | Windows operations                 | Batch files start, stop, and back up the application.                                                                                                            |
| F-006 | CI                                 | GitHub Actions runs install, format check, lint, typecheck, tests, concurrency check, a short 10/15/20-session load smoke, and build with read-only permissions. |

### 3.2 Bilingual UI

| ID    | Requirement               | Acceptance                                                                     |
| ----- | ------------------------- | ------------------------------------------------------------------------------ |
| F-010 | Arabic and English routes | `/ar` and `/en` render; `/` redirects to a resolved locale.                    |
| F-011 | RTL/LTR                   | Arabic layout has `dir="rtl"`; English has `dir="ltr"`.                        |
| F-012 | Translation dictionaries  | UI copy comes from `@sms/i18n`; both dictionaries have the same key structure. |
| F-013 | Locale persistence        | `sms_locale` cookie and `Accept-Language` are honored without breaking `/api`. |

### 3.3 Organization and branch isolation

| ID    | Requirement                        | Acceptance                                                                                                          |
| ----- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| F-020 | Organization root                  | Every tenant-owned row references one organization.                                                                 |
| F-021 | Branch belongs to one organization | `Branch.organizationId` is required and foreign-key enforced.                                                       |
| F-022 | Branch code uniqueness             | Branch codes are unique per organization, not globally.                                                             |
| F-023 | Scoped reads/writes                | Services include organization scope; branch writes verify branch ownership. Cross-scope access returns no data/404. |
| F-024 | Cross-branch roles                 | Deferred to a future authorization phase; no role model is invented in Phase 0.                                     |

### 3.4 Currency configuration

| ID    | Requirement                   | Acceptance                                                                                                                                                                     |
| ----- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| F-030 | ISO 4217 reference            | `Currency` stores three-letter codes, English/Arabic names, minor units, active flag.                                                                                          |
| F-031 | Organization base currency    | `Organization.baseCurrencyCode` references `Currency`.                                                                                                                         |
| F-032 | Precision and rounding        | Organization stores precision 0–4 and a fixed rounding mode.                                                                                                                   |
| F-033 | Enabled currencies            | `OrganizationCurrency` stores enabled currencies and optional precision overrides.                                                                                             |
| F-034 | No floating point             | No monetary amount is stored as a float. Phase 0 stores configuration only.                                                                                                    |
| F-035 | Exchange-rate snapshots       | Deferred to future finance transactions; no mutable current-rate assumption is documented.                                                                                     |
| F-036 | Historical rate configuration | `ExchangeRate` stores exact decimal text, effective dates, source, and organization scope; duplicate effective timestamps are rejected. Transaction snapshots remain deferred. |

### 3.5 Academic year and branch stages

| ID    | Requirement               | Acceptance                                                                                                                                                                     |
| ----- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| F-040 | Academic year             | Organization-level year with name, start/end dates, active flag, per-organization unique name.                                                                                 |
| F-041 | Branch stages             | A branch can have multiple stages through `BranchStage`; Phase 0 exposes no branch write route, so future branch writes must validate against the shared four-stage constants. |
| F-042 | Branch-specific calendars | Deferred; current model is organization-level.                                                                                                                                 |

### 3.6 Local documents and audit

| ID    | Requirement       | Acceptance                                                                                                                       |
| ----- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| F-050 | Upload            | Multipart POST validates organization/branch UUIDs, MIME allowlist, non-empty file, and `MAX_UPLOAD_BYTES`.                      |
| F-051 | Safe storage      | Files are written outside `public/` with generated names and exclusive-create semantics.                                         |
| F-052 | Metadata          | Attachment stores original name, MIME type, size, SHA-256, and relative storage path.                                            |
| F-053 | Retrieval         | GET requires organization scope and, for branch-scoped attachments, the matching branch. Response sets `nosniff` and `no-store`. |
| F-054 | Audit             | Attachment creation writes an `AuditLog` row in the same transaction.                                                            |
| F-055 | No sensitive data | Phase 0 does not store student health or other special-category data.                                                            |

### 3.7 Backup and recovery

| ID    | Requirement            | Acceptance                                                                                      |
| ----- | ---------------------- | ----------------------------------------------------------------------------------------------- |
| F-060 | Online backup          | Backup uses the SQLite online backup API while the application may be running.                  |
| F-061 | Integrity verification | Backup runs `integrity_check`, verifies foreign-key enforcement, and writes a SHA-256 manifest. |
| F-062 | Uploads included       | Uploads are copied and counted in the manifest.                                                 |
| F-063 | Retention              | Old backup folders are pruned according to `BACKUP_RETENTION_DAYS`.                             |
| F-064 | Restore documented     | README explains stop, copy database/uploads, verify, and restart.                               |

## 4. Non-functional requirements

### 4.1 Security

- No secrets in source, logs, test fixtures, or documentation.
- No authentication is implemented in Phase 0; LAN access must be restricted to a trusted network.
- Uploaded files must not be served directly from `public/`.
- Error responses must not expose stack traces, filesystem paths, SQL, or secrets.
- Backups and database files must not be committed.
- CI uses `permissions: contents: read`.

### 4.2 Reliability

- Foreign keys enforced.
- WAL mode and busy timeout configured for local concurrency.
- Readiness fails safely when the database is unavailable.
- Backup failure must exit non-zero and must not delete the source data.
- Restore must be possible from a verified backup without cloud access.

### 4.3 Maintainability

- Modular monolith; no premature microservices.
- Shared validation and i18n packages.
- Strict TypeScript, lint, formatting, and tests in CI.
- One phase at a time; docs updated with behavior.

### 4.4 Performance and capacity

- Target: one Windows 11 school laptop and **10–20 simultaneously active authenticated LAN users**.
- All clients use a browser and the central application server; clients never open the database file.
- SQLite WAL supports concurrent readers and short serialized writes. Writes must use short
  transactions and `BEGIN IMMEDIATE` where read-then-write is required.
- `SQLITE_BUSY` and `SQLITE_LOCKED` must be retried with bounded backoff, not surfaced as silent
  failures. The production retry helper is `apps/web/lib/sqlite-retry.ts`.
- Financial writes must use unique idempotency keys; student/attendance updates must use optimistic
  version checks or equivalent conflict handling.
- A synthetic 10/15/20-session database benchmark passed on 2026-12-06. It covered searches,
  updates, attendance, invoices, payments, reports, uploads, concurrent reads/writes, and online
  backup/restore. Evidence is in `docs/testing/concurrency-load-tests.md`.
- This is **not** yet an authenticated application/business load test. Authentication, student,
  attendance, invoice, and payment endpoints do not exist in Phase 0. Re-run the workload against
  those real endpoints on the target laptop before school deployment.
- No performance claim is made for large multi-school SaaS workloads.
- Monitor database, WAL, upload, and backup folder growth; define retention with the school.

### 4.5 Portability

- Environment-based configuration via `.env`.
- Relative paths resolve predictably from `apps/web`.
- Windows path examples use forward slashes.
- No PostgreSQL, Docker, or external service is required.

## 5. Out of scope for Phase 0

- Student, guardian, staff, attendance, examination, results, fees, payments, accounting, payroll,
  library, transport, or portal modules.
- Authentication, authorization, user roles, password reset, or audit actor identity.
- Exchange-rate snapshots or financial transactions.
- Tax, grading, promotion, legal, or accounting rules.
- Cloud hosting, Docker, Kubernetes, Redis, queues, microservices, replication, or synchronization.
- Student health data or other sensitive personal data.
- Offline-first operation. LAN deployment is not the same as offline synchronization.

## 6. Acceptance criteria

Phase 0 is accepted when:

1. `npm ci` installs successfully on a clean checkout.
2. `npm run db:setup` creates/applies the SQLite schema.
3. `npm run dev` and `npm run build && npm run start` serve `/ar` and `/en` with correct direction.
4. `/api/health/live` returns 200; `/api/health/ready` returns 200 with SQLite available.
5. `/api/v1/status` reports `local-lan` and `phase-0-local-first`, and does not claim LAN readiness.
6. Attachment upload/retrieval works with organization/branch scoping and writes an audit row.
7. `npm run test`, `npm run test:concurrency`, `npm run lint`, `npm run typecheck`, and
   `npm run build` pass.
8. A backup is created, verified, includes uploads, and is described in the README.
9. Documentation matches the actual local-first implementation and does not claim unimplemented
   features.
10. No secrets, database files, uploads, or backups are committed.
11. The synthetic 10/15/20-session workload reports zero errors, lost updates, duplicate financial
    rows, scope violations, integrity failures, and successful backup/restore.
12. **Deployment gate, not yet met:** the same workload must pass against authenticated real
    student/attendance/invoice/payment/report/upload endpoints on the target Windows 11 laptop.
    Until then the system is not school-ready and must not be declared deployment-ready.
13. **LAN gate, not yet met:** the application must not bind to a non-loopback interface for real
    school use until authentication and authorization are implemented and verified. Local
    pre-authentication LAN testing requires the explicit override and a trusted isolated network.

## 7. Open decisions

The following require explicit decisions before later phases:

- Authentication and session model for LAN users.
- Role and cross-branch authorization model.
- Student/guardian identity and privacy retention.
- Academic calendar per branch versus organization.
- Grading, promotion, and legal rules by jurisdiction.
- Currency precision/rounding by transaction type.
- Exchange-rate source and snapshot fields.
- Backup encryption and off-device retention.
- Future cloud or multi-site synchronization design, if any.
