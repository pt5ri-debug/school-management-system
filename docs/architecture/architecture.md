# Architecture

## 1. Context

The system is a bilingual school management platform for Kindergarten, Primary, Preparatory, and
Secondary stages. It must support one organization with multiple branches, strict organization and
branch data isolation, Arabic/English UI with RTL/LTR, and a multi-currency configuration foundation.

The approved deployment target for this phase is **local-first**: one Windows 11 laptop runs the
application and stores the system of record. Other school devices use a browser over the private
LAN. The implementation is deliberately a modular monolith, not a microservice system.

The previous Phase 0 stack (Next.js + NestJS + PostgreSQL + Docker Compose) is archived under
`legacy/`. It is not built or deployed. See `deployment-strategy.md` for the migration rationale and
[local-first-architecture.md](local-first-architecture.md) for the current implementation.

## 2. System shape

```mermaid
flowchart LR
  Browser[Arabic / English browser]
  subgraph Laptop["School Windows laptop"]
    Next["Next.js 16 App Router\nUI + server route handlers"]
    Shared["@sms/shared\n@sms/i18n\n@sms/validation"]
    DB[("SQLite\nSchoolData/database/school.db")]
    Files[("Local uploads\nUPLOAD_DIR")]
    Backups[("Verified backups\nBACKUP_DIR")]
    Scripts["Start / Stop / Backup\nPowerShell + batch"]
  end
  Browser -->|"HTTP, loopback by default; trusted LAN; auth required"| Next
  Next --> Shared
  Next -->|"Prisma + better-sqlite3"| DB
  Next -->|"read/write outside public/"| Files
  Scripts -->|"SQLite online backup"| Backups
  Scripts -->|"start/stop"| Next
```

There is no separate API process. Route handlers under `apps/web/app/api` provide the HTTP boundary.
There is no Redis or queue: Phase 0 has no asynchronous job requirement that justifies it.

## 3. Monorepo layout

| Path                  | Responsibility                                                                          |
| --------------------- | --------------------------------------------------------------------------------------- |
| `apps/web`            | Next.js UI, locale routes, API route handlers, Prisma schema/migrations, local scripts. |
| `packages/shared`     | School stages, money helpers, tenant scope helpers, health/status types.                |
| `packages/i18n`       | Arabic and English dictionaries, locale constants, direction helpers.                   |
| `packages/validation` | Zod schemas for locales, ISO 4217 codes, UUIDs, decimal strings, SQLite URLs.           |
| `apps/web/load-test`  | Synthetic 10/15/20-session SQLite mixed-workload harness. Not a production module.      |
| `docs`                | Architecture, requirements, deployment, data model, testing, roadmap.                   |
| `scripts/windows`     | PowerShell implementations used by the Windows batch entry points.                      |
| `legacy`              | Archived PostgreSQL/NestJS/Docker stack. Not in workspaces.                             |

Workspaces are `packages/*` and `apps/web`. The root scripts build shared packages first, then the
application. `apps/web` uses Next.js `transpilePackages` for the shared TypeScript packages.

## 4. Runtime boundaries

### 4.1 UI

- App Router with `app/[locale]` for `/ar` and `/en`.
- `apps/web/proxy.ts` resolves the locale cookie and `Accept-Language` header, then redirects to a
  locale route. It does not run on `/api`.
- `dir="rtl"` for Arabic and `dir="ltr"` for English are applied in the locale layout.
- Tailwind CSS handles logical spacing and bidirectional layout.
- The status card calls same-origin `/api/health`; authenticated readiness is available at
  `/api/health/ready` for administrators. There is no `NEXT_PUBLIC_API_BASE_URL`.

### 4.2 Route handlers

- Public: `/api/health`, `/api/health/live`, `/api/v1/status`.
- Authenticated: `/api/health/ready` requires `monitoring.health.view`.
- Authentication: `/api/v1/auth/login`, `logout`, `me`, `password`, `reset-password`, `setup`.
- Administration: `/api/v1/admin/users`, `roles`, `branches`, `permissions`, `audit`, and session
  revocation routes. Every administration route checks a permission.
- Attachments: `/api/v1/attachments` (POST) and `/api/v1/attachments/[id]` (GET), now authenticated
  and branch-authorized.
- Handlers are thin: validate with Zod, call a service, map known errors to safe responses. Unsafe
  cookie-authenticated handlers check origin and CSRF before the service call.
- All database, filesystem, and security code imports `server-only` where applicable.
- No stack traces, filesystem paths, or SQL details are returned to clients.

### 4.3 Data access

`lib/db.ts` creates one Prisma client with the SQLite driver adapter. It resolves the database path,
creates the parent directory, sets WAL mode, a 5-second busy timeout, and foreign-key enforcement
before creating the client. In development it reuses a global client across hot reloads. The
recommended database path is `SchoolData/database/school.db`; relative paths resolve from
`apps/web/`.

SQLite is a single-file database. WAL mode allows concurrent readers and serialized short writes.
The application assumes one application instance owns the database; horizontal multi-writer scaling
is out of scope. Production writes use short Prisma transactions. `lib/sqlite-retry.ts` retries
`SQLITE_BUSY` / `SQLITE_LOCKED` with bounded exponential backoff, and attachment creation retries
the whole database transaction without re-saving the file. The four-process concurrency check covers
WAL writes; the load-test harness covers 10/15/20 synthetic sessions.

### 4.3.1 Concurrency validation and database recommendation

`apps/web/load-test/` is a synthetic benchmark, not a production module. It creates a temporary
database with representative student, attendance, invoice, payment, document, and audit tables; seeds
two organizations and three branches; and runs 10, 15, or 20 worker processes. Each worker uses its
own SQLite connection and performs a deterministic 65% write mix:

- 25% student search;
- 15% student update with optimistic version checks;
- 15% attendance upsert;
- 15% invoice creation with an idempotency key;
- 15% payment recording with an idempotency key;
- 10% financial report query;
- 5% document upload.

Write transactions use `BEGIN IMMEDIATE`; the harness retries busy/locked errors and verifies:
foreign keys, integrity, lost student updates, duplicate invoices/payments, cross-organization and
cross-branch probes, document/file counts, and an online backup plus restore.

Final run on 2026-12-06 (4 vCPU AMD EPYC, 15.6 GiB RAM, Linux; Node 24.22.3; better-sqlite3
12.6.0), 1,000 operations per session:

| Sessions | Operations | Duration | p95   | p99    | Errors | Lost | Duplicate invoices/payments | Scope violations | Backup + restore |
| -------- | ---------- | -------- | ----- | ------ | ------ | ---- | --------------------------- | ---------------- | ---------------- |
| 10       | 10,000     | 1.84 s   | 3.7ms | 18.7ms | 0      | 0    | 0 / 0                       | 0                | Passed           |
| 15       | 15,000     | 2.76 s   | 4.5ms | 34.0ms | 0      | 0    | 0 / 0                       | 0                | Passed           |
| 20       | 20,000     | 3.72 s   | 8.4ms | 53.9ms | 0      | 0    | 0 / 0                       | 0                | Passed           |

Recommendation: **retain SQLite for the 10–20-user single-laptop LAN profile**, with the caveats
that only one application instance may own the database, transactions stay short, write contention
is handled with `BEGIN IMMEDIATE` plus retry, and financial writes use unique idempotency keys. This
evidence is database-level and synthetic; it does not validate authenticated application endpoints
or the future student/finance modules. Re-run the workload against the real application on the target
Windows laptop before declaring school readiness. PostgreSQL is not required by this evidence and
should be evaluated only if the real workload fails or the deployment needs multiple writers.

### 4.4 Local files

`lib/storage.ts` writes attachments below `UPLOAD_DIR`, never under `public/`. It validates the MIME
type against an allowlist, enforces `MAX_UPLOAD_BYTES`, strips directory components from the original
name, generates a UUID stored name, writes with exclusive-create semantics, and records SHA-256.
`lib/attachments.ts` checks organization and branch scope, stores metadata and an audit event in one
Prisma transaction, and deletes the file if the transaction fails. Reads verify the stored path stays
inside the upload root.

### 4.5 Audit and security logging

`lib/audit.ts` appends `AuditLog` rows. Attachment creation, login success/failure, logout, password
changes, password-reset requests/completion, user/role/branch changes, session revocation, and
bootstrap write organization-scoped audit events. `LoginAttempt` records every authentication
attempt, including unknown accounts. Both tables reject `UPDATE`/`DELETE` through SQLite triggers.
Audit details must not contain secrets or sensitive personal data.

### 4.6 Authentication and sessions

`lib/security/` contains Argon2id password hashing, policy checks, session creation/validation,
CSRF helpers, permission checks, bootstrap, and administration services. Sessions are server-side:
the browser holds an opaque random token, while SQLite stores only its SHA-256 hash. The session
cookie is HttpOnly and SameSite=Strict; the CSRF cookie is readable by the same-origin UI and must
match both the `x-csrf-token` header and the session's stored CSRF hash. See
[authentication](../security/authentication.md) and [session management](../security/session-management.md).

## 5. Tenancy and authorization design

### 5.1 Data model boundaries

- `Organization` is the tenant root.
- `Branch.organizationId` ties every branch to exactly one organization.
- Branch-scoped tables carry both `organization_id` and `branch_id` where applicable.
- `Branch`, `AcademicYear`, `AcademicTerm`, `EducationalStage`, and `Grade` are organization-scoped.
  Branch and academic-year names/codes have composite uniqueness with the organization.
- `BranchStage` carries `organization_id`, `branch_id`, and `stage_id` with composite foreign keys,
  so a branch cannot offer a stage from another organization.
- `Classroom`, `Section`, and branch-specific `AcademicCalendarEvent` rows carry both organization
  and branch identifiers. `Section` also carries `academic_year_id` and `grade_id`, with composite
  foreign keys back to those organization-scoped rows.
- `ExchangeRate` stores historical exact rate text and effective dates; transaction snapshots are
  still deferred.
- Foreign keys use `RESTRICT` for references that must not silently cascade (currency, attachments,
  audit) and `CASCADE` for owned child rows where deletion is intentional (organization branches,
  branch stages, organization currencies). CHECK constraints enforce currency precision 0–4,
  rounding modes, locale values, stage values, academic-year dates, exchange-rate format, and
  non-negative attachment sizes.
- Attachments and audit rows use a composite `(organization_id, branch_id)` foreign key, so the
  database rejects a branch from another organization even if application validation is bypassed.
- SQLite foreign keys are explicitly enabled in the application setup, backup verifier, restore
  verifier, and tests. Do not assume a new connection enables them.

### 5.2 Application scoping

Every service query includes the organization scope. A branch write additionally verifies that the
branch belongs to that organization. Attachment reads require the attachment's organization and, if
the attachment is branch-scoped, the matching branch. Cross-organization reads return 404 rather
than leaking existence.

### 5.3 Cross-branch roles

Cross-branch authorization is implemented through organization-scoped roles and explicit
`UserBranchAccess` rows. A user with `allBranches=true` can access every branch in their own
organization; a branch-scoped user can access only assigned branches. Authorization is resolved from
the authenticated session, not from a client-supplied organization or branch identifier.

`UserRole` and `UserBranchAccess` use composite organization foreign keys, so a role or branch from
another organization cannot be linked even if application code is bypassed. Admin endpoints use
permission codes (`security.user.*`, `security.role.manage`, `security.session.manage`,
`security.audit.view`) rather than hardcoded role names. Tests cover cross-organization updates,
cross-branch uploads, role escalation attempts, and CSRF failures. See
[authorization and RBAC](../security/authorization-and-rbac.md) and
[organization and branch isolation](../security/organization-and-branch-isolation.md).

### 5.4 Academic structure scoping

The Task 009 academic module follows the same boundary:

- Organization-wide configuration: educational stages, grades, academic years, and academic terms.
  These actions require all-branch access for writes; read access is permission-checked.
- Branch-scoped configuration: classrooms, sections, branch working days, and branch calendar
  events. The service calls `assertBranchAccess` before every write and before filtered reads.
- A section must use a grade whose stage is offered by the selected branch. The service checks
  `BranchStage` before creating or updating a section; the database also enforces organization and
  branch ownership through composite foreign keys.
- Organization-wide calendar events have `branch_id = NULL` and require all-branch access to create
  or change. Branch-specific events are visible to users with access to that branch; branch-scoped
  users also see organization-wide events.
- A branch-scoped actor cannot create or read another branch's sections, classrooms, or
  branch-specific events. Cross-organization identifiers return 404; accessible-organization but
  unauthorized branch identifiers return 403.
- Role permissions are additive but never widen branch scope. Holding `academic.section.create`
  does not grant access to a branch absent from `UserBranchAccess`.

### 5.5 Admission, student, guardian, and enrollment scoping

Task 010 reuses the same organization and branch boundary:

- Applications, students, application documents, enrollments, and transfers carry `branch_id`.
  Every service load starts with the authenticated organization and, for branch-scoped actors, an
  accessible branch set.
- Guardians may be organization-wide or branch-scoped. A guardian link is only created when both
  the guardian and student are visible to the actor's organization and branch scope.
- Approval validates the requested branch, academic year, stage, and grade before creating a
  student. A section must belong to the same branch, year, and grade.
- Direct registration uses the same student, guardian, link, and enrollment primitives in one
  transaction. It requires create, view, guardian-management, and enrollment permissions. It is an
  administrative shortcut, not a replacement for the reviewed admission workflow.
- Section capacity is checked and incremented inside the approval transaction. If the seat is gone,
  the student, guardian link, enrollment, number increment, decision, and audit row all roll back.
- Cross-organization identifiers return 404. An accessible-organization but unauthorized branch
  returns 403 or 404 according to the existing branch-access helper, without confirming existence.
- Document downloads re-check application visibility, branch access, and `student.document.view`;
  the stored filename is never trusted as a path.
- Role permissions never widen branch scope. Holding `admission.application.approve` does not grant
  access to another branch.

### 5.6 Attendance scoping

Daily attendance is branch-scoped. A register is unique by organization, section, attendance date,
and mode; its branch, academic year, and grade are copied from the section and protected by composite
foreign keys. Every register read/write loads the row by organization and calls branch authorization
before returning data. Reports resolve an explicit branch, an authorized branch list, or the
session's branch access; they never trust a client-supplied organization ID.

Attendance settings are branch configuration. A user without `allBranches` can read or change only
an authorized branch. Excuse review and register lifecycle actions use separate permissions, and
finalized registers are read-only until an authorized reopening records a reason and history row.

Guardian/student self-service is a separate read-only path. It uses the authenticated account's
guardian/student profile link rather than a role permission, so a linked account sees only its own
students. `attendance.parent.view` and `attendance.notification.view` are seeded for future role
policy but are not required by the link-based check.

Daily attendance is the only supported mode. `mode` is reserved for a future approved timetable
model; `PERIOD` is rejected by the service and has no tables.

### 5.7 Examination scoping

Task 013 adds organization-wide and branch-scoped assessment configuration:

- Subjects and grading scales are organization-wide. Writes require `exam.settings.manage` and
  all-branch access; reads require `exam.settings.manage` or `exam.view`.
- Exams inherit the branch from their section. Every exam read/write calls `assertBranchAccess` for
  that branch; a branch-scoped actor cannot read or change another branch's exam.
- The service verifies that the section, academic year, term, and grading scale are in the same
  organization, and that the term belongs to the exam academic year.
- Exam periods are branch-scoped and optional for an exam. Assessment categories are
  organization-wide. A schedule outside the exam term requires `exam.schedule.exception` and a
  recorded reason. Rooms are optional and must belong to the same branch.
- Marks are branch-scoped and reference an active enrollment. Each exam subject has a marks
  register. Writes require a `DRAFT` or `RETURNED` register, the appropriate mark permission, and an
  expected version for updates.
- A register moves through `DRAFT`, `SUBMITTED`, `APPROVED`, `RETURNED`, and `LOCKED`. Submission
  requires all expected marks. A submitter cannot approve their own register without
  `exam.mark.self_approve`; reopening an approved or locked register requires `exam.mark.reopen`
  and a reason.
- Makeup records link an original mark to a makeup exam and mark without overwriting the original.
  The makeup mark must use the same subject as the original mark.
- Result batches read only approved or locked registers. They support equal or score weighting,
  exact totals, basis-point percentages, missing/absent counts, and publication snapshots. A batch
  moves through `CALCULATED`, `APPROVED`, `PUBLISHED`, `LOCKED`, and `REVOKED`, with authorized
  supersession.
- Linked parents/students can read published result batches only. This is a narrow read-only view,
  not a general portal.
- Settings and exam lifecycle changes write audit events. Mark entry, corrections, and register
  transitions append to history or audit records. Published result snapshots are immutable.
- Official pass/fail, promotion, retention, rank, report-card, and transcript rules are not
  implemented. A configured pass mark is a comparison value only.

### 5.8 Library scoping

Task 015 adds branch library operations:

- A `Library` is unique by organization, branch, and code. Copies, borrowers, loans,
  reservations, incidents, and charges carry both organization and branch keys and are read or
  written only after `requireBranch`/`assertBranchAccess`.
- Catalog titles, authors, publishers, categories, and keywords are organization-wide. Copies are
  branch-owned, so the same title can exist in several branch libraries without sharing inventory.
- Circulation is transactional. Checkout and return change copy status and append status history in
  the same transaction. Partial unique indexes allow one active loan per copy and one active
  reservation per borrower/title/library.
- Loan, renewal, copy-status, incident, and charge rows are append-only. SQLite triggers reject
  updates or deletes where history must be immutable.
- Library amounts use integer minor units and an ISO 4217 currency code. Approved charges call the
  finance service to create one invoice keyed by the library charge id. Finance owns exchange-rate
  snapshots, base-currency conversion, and rounding.
- Linked-student library pages are read-only and use the same guardian/student relationship rules as
  attendance and published results.
- No barcode scanner, digital content, inter-library loan, acquisition, depreciation, offline, or
  synchronization feature is implemented.

## 6. Bilingual design

- Supported locales: `ar` (RTL) and `en` (LTR).
- `@sms/i18n` owns dictionaries, `DEFAULT_LOCALE`, `isLocale`, `matchLocaleFromAcceptLanguage`, and
  direction helpers.
- The locale cookie is `sms_locale`; the proxy keeps a user on their selected locale.
- Layout direction is set at the locale layout, not per component.
- Server-generated status/health payloads are language-neutral JSON; UI copy comes from dictionaries.
- Adding a locale requires a dictionary, direction mapping, locale route support, and tests. Do not
  add partial locales.

## 7. Multi-currency design

The foundation and settings screens define currency configuration; the finance phase adds
transaction-level exchange-rate snapshots. The library module reuses the finance snapshot path for
approved charges:

- `Currency`: ISO 4217 alphabetic code, English/Arabic names, minor units, active flag.
- `Organization.baseCurrencyCode`: must reference an existing currency; precision and rounding mode
  are organization configuration.
- `OrganizationCurrency`: which currencies are enabled per organization, with optional precision
  override.
- Rounding modes are a fixed enum: `half_up`, `half_even`, `down`, `up`. No tax or accounting policy
  is encoded.
- The Phase 1b settings screen can enable currencies, set precision 0–4, and choose a rounding mode.
  The base currency must stay enabled. No monetary transaction or exchange-rate snapshot is stored
  yet.

Money representation rules for future phases:

- Do not use floating point. Use integer minor units or exact decimal strings.
- Prisma `Decimal` maps to SQLite `DECIMAL` affinity, which does not enforce exact fixed-point
  arithmetic by itself. Any future monetary column must therefore use an application-level decimal
  strategy (integer minor units preferred) and tests for rounding/overflow.
- Future financial transactions must persist an immutable exchange-rate snapshot at transaction
  time: source currency, target currency, rate, rate timestamp, rate source, and rounding policy.
  Never recompute historical amounts from a mutable current-rate table.

## 8. Health and observability

- Liveness: process is up, no database query.
- Readiness: executes `SELECT 1` through Prisma; returns 503 with a safe message if unavailable.
- Status: phase, deployment profile, locales, and capability list. The capability list reports
  `local-only-default` and `lan-opt-in`; LAN readiness is not claimed until authentication exists.
- Logs are local process logs. Do not log secrets, full connection strings, student data, or
  attachment contents.
- No external telemetry is required. Next.js telemetry can be disabled with
  `NEXT_TELEMETRY_DISABLED=1`.

## 9. Backup and recovery

`scripts/backup.mjs` uses the SQLite online backup API, checkpoints WAL into a standalone database
file without sidecars, copies uploads, writes a manifest with a SHA-256 database hash and upload
counts, runs `integrity_check`, verifies the copy, and prunes old folders by retention. `--verify` re-checks an existing backup. A backup is not a synchronization
mechanism; it is a point-in-time recovery artifact.

## 10. Explicit non-goals for Tasks 010–013

- Staff/HR, period attendance, official grading/promotion rules, finance, accounting, payroll, or
  general portal modules. Tasks 010–013 deliver admission/enrollment, student affairs, daily
  attendance, and the examination lifecycle.
- Report cards, transcripts, general parent/student portals beyond the read-only published-result
  view, rubrics, and moderation by a second marker.
- Parent/student self-service beyond read-only results, bulk import/export, and portal
  notifications.
- Timetable generation or automatic section allocation. Working days are configuration only, and
  period attendance is not implemented.
- Exchange-rate snapshots, invoices, payments, journals, or tax rules.
- Cloud hosting, Docker, Kubernetes, separate API servers, Redis, queues, or microservices for the
  active local profile.
- Multi-primary replication, offline-first clients, or automatic bidirectional synchronization.
- Student health data, medical notes, custody orders, biometrics, or other special-category data.

## 11. Decisions required later

Record and approve before implementation:

- Authentication method and session model for a LAN-only Windows deployment.
- Role model and cross-branch authorization rules.
- Student/guardian identity model and privacy retention rules.
- Academic calendar rules per branch versus organization.
- Official grading, pass/fail, promotion, retention, rank, report-card, transcript, and
  legal/regulatory rules by jurisdiction.
- Currency precision overrides and rounding policy by transaction type.
- Exchange-rate source, snapshot fields, and historical revaluation policy.
- Backup encryption, off-device retention, and disaster-recovery targets.
- Whether a future cloud/multi-site deployment needs a separately designed synchronization service.
