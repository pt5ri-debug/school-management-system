# School Management & Student Affairs System

A bilingual (Arabic and English), multi-branch school management platform for Kindergarten,
Primary, Preparatory, and Secondary stages.

> **Current status: Phase 0 foundation + Task 007 authentication + Task 008 user management +
> Task 009 academic structure + Task 010 student admission and enrollment + Task 011 student
> affairs and records management + Task 012 attendance management + Task 013 examination lifecycle +
> Task 014 financial management + Task 015 library management + Task 016 transportation and bus
> management + Task 017 human resources + Task 018 payroll preparation + Task 019 procurement and
> assets + Task 020 facilities and maintenance + Task 021 communications + Task 022 reporting +
> Task 023 document management + Task 024 system settings and localization.**
> The active deployment is one Next.js application on a Windows 11 laptop backed by SQLite. It binds
> to loopback by default and can serve a trusted private LAN. Local accounts, Argon2id passwords,
> server-side sessions, permission-based authorization, CSRF protection, a security administration
> interface, academic structure configuration, the admission-to-enrollment workflow, daily
> attendance, organization/currency settings, and the examination lifecycle are implemented.
> Finance, library, transportation, HR, payroll preparation, procurement, facilities, communications,
> reporting, document management, and central settings are implemented. Accounting, tax, payroll
> payment confirmation, official promotion/report-card rules, external messaging, and general portal
> workflows are not implemented.
> Do not start the next phase without explicit approval.

## Active architecture

The earlier Next.js + NestJS + PostgreSQL + Docker Compose stack is archived under `legacy/` and is
not part of the active build. The active local-first profile is:

- one Next.js 16 App Router application with server route handlers;
- one SQLite database file on the school laptop;
- local filesystem storage for attachments;
- configurable `HOST` and `PORT`, loopback by default;
- Windows start, stop, backup, and restore scripts;
- no cloud service, Redis, queue, separate API process, replication, or offline synchronization.

A local installation is the system of record for that school. It is not an offline-first client and
does not synchronize with a cloud copy.

## What Task 016 delivers

- Branch and academic-year transportation settings for service days, morning/afternoon windows,
  vehicle capacity, subscription approval, route changes, exceptions, cancellation notice,
  suspension limits, reconciliation, and the transportation fee currency. Policies are stored data,
  not hard-coded school rules.
- Fleet registry with vehicle capacity, registration/insurance/inspection expiry, status history,
  document links, and maintenance records.
- Branch-scoped drivers and supervisors with licence metadata and time-bounded vehicle assignments.
- Routes with ordered stops, operating days, default vehicle/driver/supervisor, and immutable trip
  stop snapshots.
- Student subscriptions with eligibility checks, capacity checks, approval, suspension, resumption,
  cancellation, and append-only history.
- Trip planning, roster generation, start/complete/interrupt/cancel transitions, boarding,
  drop-off, absence, not-boarded, and exception movement records, plus reconciliation before
  completion when configured.
- Incidents with severity, escalation, investigation, resolution, and append-only history.
- Transportation fee rules and charges. Approved charges create one idempotent finance invoice
  through `createTransportationChargeInvoice`; the finance module owns exchange-rate snapshots and
  rounding.
- Bilingual admin pages under `/{locale}/admin/transportation` and read-only linked-student pages
  under `/{locale}/transportation`, with permission checks, branch scoping, and CSV reports.
- Permission-checked REST routes under `/api/v1/admin/transportation` and
  `/api/v1/transportation`, with CSRF and same-origin checks on writes.
- Integration coverage for settings, fleet, staff, routes/stops, subscriptions, trips, movements,
  reconciliation, incidents, fee rules/charges, and reports.

Task 016 does not implement live GPS tracking, driver mobile apps, parent push notifications,
automatic route optimisation, barcode/RFID boarding, or offline synchronization. It stores no
student health data and does not claim synchronization between deployments.

## What Task 015 delivers

- Branch library configuration with bilingual names, opening hours, borrowing limits, loan and
  renewal periods, reservation policy, eligibility blocks, and charge policy. Policies are stored
  data and are not hard-coded school rules.
- Catalog titles, authors, publishers, categories, keywords, ISBN, classification, shelf location,
  and bilingual descriptions. Physical copies have barcodes, accession numbers, condition, status
  history, acquisition metadata, and branch/library ownership.
- Student and staff borrowers, active-loan limits, suspension/restoration, eligibility checks for
  overdue loans, lost copies, and open incidents, and optional active-enrollment enforcement.
- Checkout, return, renewal, and reservation queues with transactional copy-status changes,
  partial unique indexes preventing duplicate active loans and reservations, and append-only loan,
  renewal, status-history, incident, and charge records.
- Lost, damaged, overdue, and other incidents with investigation, resolution, waiver, copy
  withdrawal, and optional charge generation. Charge approval creates one idempotent finance
  invoice through the finance service layer, preserving the finance exchange-rate snapshot.
- Bilingual admin pages under `/{locale}/admin/library` and read-only linked-student pages under
  `/{locale}/library`, with permission checks, branch scoping, and CSV reports.
- Permission-checked REST routes under `/api/v1/admin/library` and `/api/v1/library`, with CSRF and
  same-origin checks on writes.
- Integration coverage for library configuration, catalog/copy registration, checkout, return,
  incidents, charge approval, and finance invoice creation.

Task 015 does not implement a barcode scanner integration, RFID, digital content lending, external
library protocols, inter-library loans, purchase orders, depreciation accounting, or offline
operation. It stores no student health data and does not claim synchronization between deployments.

## What Task 014 delivers

- Fee categories, fee items, payment methods, fee structures, and student fee assignments.
- Invoices, invoice lines, installments, payments, allocations, advances, and payment reversal.
- Discounts, refunds, invoice adjustments, and cashier sessions with approval workflows.
- Branch finance settings, academic-year finance configuration, document numbering, and audit
  events.
- Finance reports, CSV export, print templates, and read-only parent/student portal views.
- Integer minor units, organization base currency, exact exchange-rate snapshots, and deterministic
  rounding.

Task 014 does not implement a chart of accounts, journals, ledgers, trial balance, tax, payroll,
statutory reports, cross-currency settlement, payment gateways, bank reconciliation, or cheque
clearing.

## What Task 013 delivers

- Organization identity editing for English/Arabic names, default locale, and time zone, plus branch
  time-zone configuration.
- Currency settings for the base currency, enabled currencies, precision 0–4, and rounding policy.
  The base currency cannot be disabled and organization-wide writes require all-branch access.
- Organization-wide subjects and grading scales with bilingual labels and non-overlapping percentage
  bands in basis points.
- Exam periods, assessment categories, and schedules with date, start time, duration, room, and an
  authorized term-exception reason when an examination falls outside its term.
- Exams scoped to one section and academic year, with optional term and grading scale, a
  draft/published/closed lifecycle, and authorized reopening with a reason.
- Exact marks stored as integer hundredths, with per-subject maximum and optional configured pass
  mark, absence/excused status, optimistic version checks, append-only mark history, and append-only
  status history.
- Marks registers with expected/entered counts and a draft, submitted, reviewed, approved, locked,
  returned, or reopened workflow. A user cannot approve a register they submitted without the
  explicit self-approval permission.
- Makeup requests with approve, schedule, complete, and cancel transitions. A makeup mark must use
  the same subject as the original mark.
- Weighted result batches per section, academic year, term, and optional exam period. Batches move
  through calculated, approved, published, locked, revoked, and superseded states; publication
  stores immutable subject/student snapshots and reads only approved marks.
- Result reports for schedules, missing marks, absence/makeups, subject statistics, pass/fail, and
  student results, with CSV export.
- Read-only parent/student result views limited to linked students and published batches.
- Permission-checked REST routes under `/api/v1/admin/exams`, `/api/v1/admin/students/:id`, and
  `/api/v1/me`, plus bilingual admin pages and i18n dictionaries.
- Integration tests for settings, currency protection, all-branch enforcement, grading-band overlap,
  exam periods, schedules, term exceptions, mark registers, makeups, weighted results, publication,
  stale versions, and branch isolation.

Task 013 does not implement finance, accounting, payroll, official report cards, transcripts,
period attendance, external messaging, cloud synchronization, or offline-first operation. The
parent/student result view is read-only and limited to published batches. It stores no student
health data.

## What Task 012 delivers

- One daily attendance register per section, academic year, date, and mode, with expected students
  resolved from active enrollments on that date.
- Present, absent, late, excused-absence, and early-departure statuses, optimistic version checks,
  bulk marking, register submission, finalization, and authorized reopening with a reason.
- Append-only register-status and record-change history. Finalized registers and records are
  read-only until reopened. Deletes are rejected by SQLite triggers.
- Absence excuses with submit, review, approve, reject, and return-for-correction transitions.
  Approval records the excuse without erasing the original absence; reports separate excused and
  unexcused absences.
- Branch attendance settings for school hours, late and early-departure thresholds, completeness,
  reopening, absence thresholds, and internal guardian notifications.
- Working-day based reports by branch, grade, section, student, month, term, and year, with CSV
  export. Period attendance is not available because no accepted timetable model exists.
- Read-only guardian/student attendance pages for linked students only, plus in-app notifications.
- Permission-checked service layer and REST routes under `/api/v1/admin/attendance` and
  `/api/v1/attendance`, with CSRF and same-origin checks on writes.
- Bilingual admin and guardian/student UI with Arabic and English labels.
- Integration tests for register lifecycle, non-working-day exceptions, record corrections,
  finalization protection, branch isolation, excuses, reports, notifications, and linked-student
  visibility.

Task 012 does not implement period attendance, examinations, grading rules, finance, accounting,
payroll, external messaging, cloud synchronization, or offline-first operation. It stores no
student health data.

## What Task 011 delivers

- Consolidated student affairs records that combine permanent student data, enrollment history,
  guardians, admission applications, requests, transfers, withdrawals, re-admissions, official
  documents, administrative notes, and audit activity.
- Configurable administrative request types with controlled transitions from draft through review,
  approval, completion, rejection, cancellation, and return for correction. Rejection requires a
  reason and every transition is recorded in append-only history.
- Section, grade, branch, and external-school transfers. Internal transfers complete
  transactionally, preserve the previous enrollment as `TRANSFERRED`, and move section capacity.
- Withdrawals with configurable clearance requirements. Finance and library items are manual because
  those modules are not integrated; the UI and API do not claim automatic financial clearance.
- Re-admission of a withdrawn student into a new enrollment without duplicating the student record.
- Bilingual official certificates and letters generated from verified source snapshots. Documents
  have a verification code, reprint counter, revocation reason, and append-only event history.
- Confidentiality-controlled administrative notes. Restricted notes require the separate
  `student-affairs.confidential.view` permission and are excluded from reports.
- Branch-scoped reports and CSV export. CSV cells are escaped against formula injection.
- Permission-checked service layer and REST routes under
  `/api/v1/admin/student-affairs`, with CSRF and same-origin checks on writes.
- Bilingual admin UI under `/{locale}/admin/student-affairs`: dashboard, records, record detail,
  requests, request detail, transfers, withdrawals, re-admissions, certificates, notes, and reports.
- Integration tests for the request, transfer, withdrawal, clearance, re-admission, document, note,
  report, cross-branch isolation, and permission-gating paths.

Task 011 does not implement finance, accounting, library clearance, attendance, examinations,
grading rules, payroll, portals, cloud deployment, or offline synchronization. It stores no student
health data. The module runs on the school network; it is not an offline-first client.

## What Task 010 delivers

- Admission applications with draft, submitted, under-review, documents-pending, waitlisted,
  approved, rejected, withdrawn, and enrolled states. Approval creates the student and guardian
  records in one database transaction.
- Direct student registration that creates the student profile, guardian record, guardian link, and
  enrollment in one transaction, in addition to the reviewed admission workflow.
- Student profiles with configurable student numbers, status history, guardian links, documents,
  applications, and enrollment history.
- Guardian records with primary, emergency, pickup, and communication flags per student link.
- Enrollment, transfer, withdrawal, and re-admission workflows. Section capacity is enforced inside
  the same write transaction; a full section rolls back the entire approval.
- Duplicate-name/date-of-birth warnings before approval, configurable required-document rules, and
  per-document accept/reject/replacement review.
- Organization-configurable application, student, and guardian number prefixes and document
  categories.
- Permission-checked service layer and REST routes under `/api/v1/admin/admissions`,
  `/api/v1/admin/students`, `/api/v1/admin/guardians`, `/api/v1/admin/enrollments`, and
  `/api/v1/admin/admission-settings`, with CSRF and same-origin checks on writes.
- Bilingual admin UI under `/{locale}/admin`: admissions, application detail, students, student
  registration, student detail, guardians, guardian detail with student linking, enrollments,
  enrollment detail, and admission settings.
- Integration tests for the full admission/enrollment lifecycle, document requirements, duplicate
  warnings, atomic capacity rollback, concurrent last-seat approval, and cross-branch isolation.

Task 010 does not implement attendance, examinations, grading rules, finance, accounting, payroll,
portals, cloud deployment, or offline synchronization. It stores no student health data.

## What Task 009 delivers

- Configurable academic structure for the school: organization profile view, branches with offered
  stages, academic years, academic terms, educational stages, grades, classrooms, sections, academic
  calendar events, and branch working days.
- Prisma models and a committed SQLite migration for `EducationalStage`, `Grade`, `Classroom`,
  `Section`, `AcademicTerm`, `SchoolCalendar`, and `AcademicCalendarEvent`, with organization and
  branch foreign keys, composite uniqueness, and date/capacity check constraints.
- One-active-academic-year enforcement, non-overlapping terms inside a year, section capacity versus
  enrolled count, and branch-stage consistency for section grades.
- Permission-checked service layer and REST route handlers under
  `/api/v1/admin/academic/*`, with CSRF and same-origin checks on writes.
- Bilingual admin UI under `/{locale}/admin`: school profile, branches, academic years, terms,
  stages, grades, sections, classrooms, academic calendar, and branch academic settings.
- Arabic and English labels for the new screens with RTL/LTR layout support.
- Integration tests for academic CRUD, term overlap rejection, capacity protection, grade-stage
  moves with existing sections, calendar settings, and branch-scoped access.
- Academic audit events for configuration changes.

Task 009 itself did not implement student enrollment, attendance, examinations, grading rules,
finance, accounting, payroll, portals, cloud deployment, or offline synchronization. Task 010 adds
student admission and enrollment; attendance and later business modules remain out of scope. The
working-days setting is configuration only; timetable generation is not implemented.

## What Task 008 delivers

- Account categories for system administrators, organization administrators, branch managers,
  principals, administrative staff, teachers, accountants, student-affairs staff, librarians,
  students, guardians, and auditors.
- Optional username, employee number, default branch, and required password change at next sign-in.
- A minimal `PersonProfile` record for staff/teacher/student/guardian identity linking. It does not
  contain academic, attendance, financial, health, or special-category data.
- Guardian-to-student profile links for future portal authorization. Task 008 itself did not create
  a student business record; Task 010 adds the administrative student and guardian records.
- Branch-scoped administration. A user without `all_branches` sees and manages only accounts linked
  to their assigned branches. Organization administrators with all-branch access see the
  organization.
- Role copy and role activation controls, protected by anti-escalation checks.
- Admin UI at `/{locale}/admin`: dashboard, users, user detail, roles, permissions, branch access,
  sessions, audit log, and profiles.
- Admin API routes for user create/update/list, roles, branch access, locking, password reset,
  sessions, profiles, guardian links, dashboard, and audit search.
- Integration tests for branch isolation, profile ownership, anti-escalation, deactivation, lock,
  password reset, role copy, and dashboard/audit scoping.

## What Task 007 delivers

- `User`, `Role`, `Permission`, `UserRole`, `RolePermission`, `UserBranchAccess`, `Session`,
  `LoginAttempt`, and `PasswordResetToken` models.
- Argon2id password hashing (`hash-wasm`, portable WebAssembly implementation), configurable
  password policy, and a one-time local password-reset token flow. The WASM build avoids
  platform-specific native binaries on Windows and Linux.
- Server-side sessions with hashed tokens, HttpOnly/SameSite cookies, idle and absolute expiry,
  rotation on login, logout, administrator revocation, and revocation on deactivation/password
  change.
- Login lockout, generic login failures, append-only login attempts, and security audit events.
- Permission-based RBAC with organization and branch isolation. Roles are organization-scoped and
  users can hold multiple roles and explicit branch access.
- CSRF double-submit protection, request-origin checks, strict request validation, and no client-
  supplied organization scope for protected operations.
- Authenticated attachment upload/download; the previous unauthenticated attachment routes are
  replaced.
- A bilingual login page, first-administrator setup page, and administration console for users,
  roles, branch access, sessions, reset tokens, and audit events. Task 008 replaces the single
  console page with a dashboard and dedicated user, role, permission, branch-access, session,
  audit-log, and profile pages.

Task 008's person profiles remain identity-linking records. Task 010 adds the student, guardian,
admission, document, and enrollment business records. Task 012 adds daily attendance. Task 013 adds
organization/currency settings and the examination lifecycle. Task 014 adds finance workflows,
Task 015 adds library management, Task 016 adds transportation operations, Task 017 adds HR, and
Task 024 adds central system settings and localization. Still not implemented: period attendance,
official grading/promotion, report cards, transcripts, accounting, tax, general portals, email/SMS,
MFA/SSO, multi-organization identities, TLS termination, or a dedicated break-glass CLI.

## Technology stack

| Area            | Choice                                  | Pinned version            |
| --------------- | --------------------------------------- | ------------------------- |
| Runtime         | Node.js                                 | 24.x in CI                |
| Package manager | npm workspaces                          | npm 10+                   |
| Language        | TypeScript                              | 5.9.3                     |
| Application     | Next.js App Router, React, Tailwind CSS | 16.5.0, 19.3.1, 4.3.5     |
| Server routes   | Next.js Route Handlers                  | 16.5.0                    |
| Database        | SQLite                                  | via better-sqlite3 12.6.0 |
| ORM             | Prisma Client and Prisma Migrate        | 7.10.1                    |
| SQLite adapter  | `@prisma/adapter-better-sqlite3`        | 7.10.1                    |
| Validation      | Zod                                     | 4.6.7                     |
| Passwords       | `hash-wasm` (Argon2id, portable WASM)   | 4.13.0                    |
| Tests           | Vitest                                  | 5.1.2                     |
| Lint/format     | ESLint flat config, Prettier            | 10.16.0, 3.10.2           |

Prisma 7 requires a driver adapter. The generated Prisma client is emitted to
`apps/web/src/generated/prisma` and is ignored by Git. `npm ci` may print a deprecation warning for
the transitive `prebuild-install` dependency used by `better-sqlite3`; it is not a direct dependency.

## Repository layout

```text
.
├── apps
│   └── web                  # Next.js app, API route handlers, Prisma, security services, scripts
│       ├── app              # App Router pages and API routes
│       ├── components       # Login, setup, admin, academic, and admission UI
│       ├── lib              # Database, storage, audit, status, environment
│       │   ├── academic     # Academic structure defaults, schemas, service, HTTP helpers
│       │   ├── admissions   # Admission, student, guardian, document, enrollment services
│       │   └── security     # Authentication, sessions, CSRF, RBAC, admin services
│       ├── load-test        # Synthetic database workload harness
│       ├── prisma           # SQLite schema and committed migrations
│       ├── scripts          # Backup, restore, concurrency and launcher scripts
│       └── tests            # Route, SQLite, and security tests
├── packages
│   ├── i18n                 # Arabic/English dictionaries and direction helpers
│   ├── shared               # Domain types, school stages, money and tenant helpers
│   └── validation           # Shared Zod schemas
├── scripts/windows          # PowerShell start, stop, backup and firewall helpers
├── docs                     # Architecture, requirements, data model, security, testing, roadmap
├── SchoolData               # Created locally; ignored by Git
├── legacy                   # Archived PostgreSQL/NestJS/Docker stack; not built
├── .github/workflows/ci.yml
├── .env.example
├── AGENTS.md
└── README.md
```

## Prerequisites

- Windows 11 for the intended deployment target; development can run on Linux/macOS.
- Node.js **22.12 through 25** (Node 24 LTS recommended and used in CI). Node 26 is not supported by
  the pinned `better-sqlite3@12.6.0`.
- npm **10 or newer**.
- A local folder for the database, attachments, backups, and logs.
- No PostgreSQL server, Docker installation, Redis, or internet connection is required.

`better-sqlite3` ships prebuilt binaries for common Windows/Node combinations. If npm cannot find a
prebuilt binary, install Microsoft C++ build tools and Python, then run `npm rebuild better-sqlite3`.

## Setup

1. Install dependencies:

   ```bash
   npm ci
   ```

2. Create the environment file:

   ```bash
   copy .env.example .env
   ```

   The default data layout is `SchoolData/database/school.db`, `SchoolData/documents`,
   `SchoolData/backups`, and `SchoolData/logs`. Use forward slashes in Windows paths, for example
   `DATABASE_URL=file:D:/SchoolData/database/school.db`. Do not add `NODE_ENV` to `.env`; build and
   start scripts set it explicitly.

3. Generate Prisma and apply migrations:

   ```bash
   npm run db:setup
   ```

4. Start development mode:

   ```bash
   npm run dev
   ```

   Open <http://localhost:3000>. Locale routes are `/ar` and `/en`. There is no default account or
   password.

5. Create the first administrator. Generate a random token of at least 32 characters, set it as
   `BOOTSTRAP_TOKEN` in `.env`, start the app, and open `/ar/setup` or `/en/setup`. The setup page
   creates the organization, first branch, administrator role, and administrator account. Remove
   `BOOTSTRAP_TOKEN` from `.env` after setup. See
   [initial administrator setup](docs/security/initial-admin-setup.md).

6. Sign in at `/ar/login` or `/en/login`, then open `/ar/admin` or `/en/admin`. Task 008 admin
   pages are `/users`, `/roles`, `/permissions`, `/branch-access`, `/sessions`, `/audit-log`, and
   `/profiles` under the locale prefix. Academic pages start at `/admin/school`; Task 010 pages are
   `/admin/admissions`, `/admin/students`, `/admin/guardians`, `/admin/enrollments`, and
   `/admin/admission-settings`. Accounts created with a temporary password must change it before
   the admin area becomes available.

## Production build and local start

```bash
npm run build
npm run start
```

`npm run start` uses `apps/web/scripts/run-next.mjs`, honoring `HOST` and `PORT`. The default is
`HOST=127.0.0.1`, `PORT=3000`. Set `HOST=0.0.0.0` or the laptop's private IPv4 address to serve a
trusted LAN. Protected routes require authentication. Plain HTTP is not transport-encrypted; use a
trusted private network or an approved HTTPS terminator. The database must be migrated with
`npm run prisma:migrate:deploy` after a fresh checkout or a new migration; `npm run db:setup` does
generation and migration.

After updating an existing installation, run `npm run db:setup` and restart the application. The
migration `20261208150000_restore_admin_permissions` restores permissions added by Tasks 013-016 to
existing `administrator` roles. If a menu item is still missing, verify the account's role has the
corresponding `*.view` permission under `/admin/roles`.

### Windows daily use

After the first successful `npm ci`, `npm run build`, and `npm run db:setup`:

- `Start-School-System.bat` checks dependencies, applies pending migrations, starts the hidden
  server, waits for the port, and prints local/LAN URLs.
- `Stop-School-System.bat` stops the managed server without deleting data.
- `Backup-School-Data.bat` creates a verified online backup while the application is running.
- `Restore-School-Data.bat` requires explicit confirmation and creates a safety backup.

Logs go to `LOG_DIR` (`SchoolData/logs` by default); the managed PID is `.run/server.pid`. The
firewall helper is documented in [LAN configuration](docs/deployment/lan-configuration.md) and
requires `-AllowAuthenticated` plus a trusted private network.

## HTTP routes

| Route                                         | Purpose                                                                          |
| --------------------------------------------- | -------------------------------------------------------------------------------- |
| `/api/health`, `/api/health/live`             | Liveness, no database query.                                                     |
| `/api/health/ready`                           | Authenticated readiness; 200 when SQLite is reachable, otherwise 503.            |
| `/api/v1/status`                              | Phase, deployment profile, locales, and capabilities.                            |
| `POST /api/v1/auth/setup`                     | One-time first administrator setup; requires `x-bootstrap-token`.                |
| `POST /api/v1/auth/login`                     | Email/password login; sets session and CSRF cookies.                             |
| `POST /api/v1/auth/logout`                    | Authenticated logout; requires CSRF.                                             |
| `GET /api/v1/auth/me`                         | Current user, roles, permissions, and branch access.                             |
| `POST /api/v1/auth/password`                  | Authenticated password change; requires CSRF.                                    |
| `POST /api/v1/auth/reset-password`            | Consume a one-time administrator-issued reset token.                             |
| `/api/v1/admin/*`                             | Permission-checked user, role, branch, session, and audit administration.        |
| `/api/v1/admin/academic/*`                    | Permission-checked academic structure, calendar, and settings routes.            |
| `/api/v1/admin/settings/*`                    | Central organization, branch, localization, numbering, and configuration routes. |
| `/api/v1/admin/admissions/*`                  | Permission-checked application, document, decision, and review routes.           |
| `/api/v1/admin/students/*`                    | Permission-checked student profiles, registration, status, and guardian links.   |
| `/api/v1/admin/guardians/*`                   | Permission-checked guardian records and guardian-to-student links.               |
| `/api/v1/admin/enrollments/*`                 | Permission-checked enrollment, transfer, and withdrawal routes.                  |
| `/api/v1/admin/admission-*`                   | Admission settings and document-category administration.                         |
| `/api/v1/admin/exams/*`                       | Permission-checked exam periods, schedules, registers, makeups, results.         |
| `/api/v1/admin/students/:id/academic-results` | Permission-checked published result history for one student.                     |
| `/api/v1/me/students/:id/results`             | Linked parent/student read-only published results.                               |
| `POST /api/v1/attachments`                    | Authenticated multipart upload with optional `branchId` and `file`.              |
| `GET /api/v1/attachments/:id`                 | Authenticated download with optional `branchId` query parameter.                 |

Health/status routes are intentionally public. Every tenant-data route requires a session and the
appropriate permission. Unsafe cookie-authenticated routes require `x-csrf-token`.

## Environment variables

| Variable                       | Required | Default                                    | Notes                                                              |
| ------------------------------ | -------- | ------------------------------------------ | ------------------------------------------------------------------ |
| `HOST`                         | No       | `127.0.0.1`                                | Bind address. Use a private LAN address only on a trusted network. |
| `PORT`                         | No       | `3000`                                     | Application port, 1–65535.                                         |
| `ALLOW_UNAUTHENTICATED_LAN`    | No       | `false`                                    | Deprecated compatibility flag; keep false.                         |
| `APP_ORIGIN`                   | No       | empty                                      | Optional canonical origin for Origin checks.                       |
| `SESSION_COOKIE_SECURE`        | No       | `false`                                    | Set true only when serving over HTTPS.                             |
| `SESSION_IDLE_MINUTES`         | No       | `30`                                       | Idle session timeout.                                              |
| `SESSION_ABSOLUTE_HOURS`       | No       | `12`                                       | Absolute session lifetime.                                         |
| `LOGIN_MAX_ATTEMPTS`           | No       | `5`                                        | Failures before temporary lockout.                                 |
| `LOGIN_LOCK_MINUTES`           | No       | `15`                                       | Lockout duration.                                                  |
| `PASSWORD_MIN_LENGTH`          | No       | `12`                                       | Minimum password length.                                           |
| `PASSWORD_MAX_LENGTH`          | No       | `128`                                      | Maximum password length.                                           |
| `PASSWORD_REQUIRE_UPPER`       | No       | `true`                                     | Require uppercase letter.                                          |
| `PASSWORD_REQUIRE_LOWER`       | No       | `true`                                     | Require lowercase letter.                                          |
| `PASSWORD_REQUIRE_NUMBER`      | No       | `true`                                     | Require number.                                                    |
| `PASSWORD_REQUIRE_SYMBOL`      | No       | `false`                                    | Require symbol when true.                                          |
| `PASSWORD_RESET_TOKEN_MINUTES` | No       | `30`                                       | One-time reset token lifetime.                                     |
| `BOOTSTRAP_TOKEN`              | No       | empty                                      | One-time setup token; empty disables `/setup`.                     |
| `DATABASE_URL`                 | No       | `file:../../SchoolData/database/school.db` | SQLite URL. Relative paths resolve from `apps/web/`.               |
| `UPLOAD_DIR`                   | No       | `../../SchoolData/documents`               | Attachment folder outside `public/`.                               |
| `MAX_UPLOAD_BYTES`             | No       | `10485760`                                 | Per-file upload limit.                                             |
| `MAX_LOGO_BYTES`               | No       | `2097152`                                  | Institution logo limit; must be lower than the upload limit.       |
| `BACKUP_DIR`                   | No       | `../../SchoolData/backups`                 | Backup destination.                                                |
| `BACKUP_RETENTION_DAYS`        | No       | `14`                                       | Old backup folders pruned after a successful backup.               |
| `LOG_DIR`                      | No       | `../../SchoolData/logs`                    | Windows start-script log destination.                              |
| `PDF_FONT_PATH`                | No       | auto-detect                                | TrueType font with Arabic glyphs for official document PDFs.       |

Never commit `.env`, database files, uploads, backups, real passwords, or the bootstrap token. They
are covered by `.gitignore`.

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

`npm run test` runs shared-package tests, web route/SQLite integration tests, security tests, and
the admission/enrollment lifecycle suite (9 tests). Security coverage includes Argon2id hashing, generic login
failures, lockout, session rotation/expiry/revocation, CSRF, strict validation, RBAC escalation
attempts, organization and branch isolation, upload authorization, and concurrent sessions.
Admission coverage includes document requirements, duplicate warnings, atomic capacity rollback,
concurrent last-seat approval, and cross-branch application isolation. The latest evidence and exact
commands are in [security test results](docs/testing/security-test-results.md).

`npm run test:concurrency` runs four separate processes against one WAL-mode SQLite database.
`npm run test:load` runs the synthetic database workload and writes a JSON report with `--report`.
The synthetic results are database-level evidence, not an authenticated application load test.

## Backup and restore

```bash
npm run backup
npm run verify:backup
npm run restore -- --backup SchoolData/backups/20261206-134500 --confirm RESTORE
```

Backup uses the SQLite online backup API, checkpoints WAL, copies uploads, writes a SHA-256 manifest,
runs integrity checks, and prunes old folders. Restore verifies the backup, creates a safety backup,
requires explicit confirmation, and verifies the restored database. See
[backup and restore](docs/operations/backup-and-restore.md),
[backup policy](docs/operations/backup-policy.md), and
[database restore](docs/operations/database-restore.md).

## Deployment profiles

### Local-first / on-premises

- One Windows 11 laptop is the system of record.
- SQLite, local uploads, local backups.
- Browser clients use the private LAN; the laptop must be running.
- Authentication is required; plain HTTP is not encrypted.
- No internet is required.

### Cloud

Not implemented in this repository. There is no cloud deployment profile, no dual-primary
replication, and no automatic bidirectional synchronization. Cloud and local installations would be
separate deployment profiles until a separately designed and approved synchronization solution
exists.

### Containers

Docker Compose is not part of the active profile. The archived `legacy/` stack is not built or
deployed. Do not document or claim a Docker run path that does not exist in the active code.

## Security limitations

- One user belongs to one organization. Multi-organization identities are not implemented.
- No MFA, SSO, LDAP, OAuth, email delivery, or SMS.
- No TLS termination in the application. Use a trusted private network or an approved HTTPS
  terminator; set `APP_ORIGIN` and `SESSION_COOKIE_SECURE=true` when HTTPS is used.
- No dedicated break-glass CLI. If the only administrator is locked out, use a verified backup or a
  controlled local recovery with the application stopped.
- The administration UI is intentionally minimal and is not a full identity-management product.
- No student health or other special-category data is stored. Admission documents are limited to
  configured identity/school categories; do not add health documents without an approved privacy
  design.
- School-specific legal, grading, tax, and accounting rules are not invented; they remain decisions
  for later phases.

## Documentation

- [Architecture](docs/architecture/architecture.md)
- [Requirements](docs/requirements/requirements.md)
- [Deployment strategy](docs/architecture/deployment-strategy.md)
- [Data model decisions](docs/database/data-model-decisions.md)
- [Schema overview](docs/database/schema-overview.md)
- [Authentication](docs/security/authentication.md)
- [Password policy](docs/security/password-policy.md)
- [Session management](docs/security/session-management.md)
- [Authorization and RBAC](docs/security/authorization-and-rbac.md)
- [Organization and branch isolation](docs/security/organization-and-branch-isolation.md)
- [LAN security](docs/security/lan-security.md)
- [Security audit logging](docs/security/security-audit-logging.md)
- [Initial administrator setup](docs/security/initial-admin-setup.md)
- [Security test results](docs/testing/security-test-results.md)
- [Student affairs and records](docs/student-affairs/README.md)
- [Monitoring and audit overview](docs/monitoring/monitoring-overview.md)
- [Audit log integrity](docs/monitoring/audit-log.md)
- [Operational health](docs/monitoring/operational-health.md)
- [Monitoring test results](docs/monitoring/monitoring-test-results.md)
- [Windows installation](docs/deployment/windows-installation.md)
- [LAN configuration](docs/deployment/lan-configuration.md)
- [Implementation roadmap](docs/roadmap/implementation-phases.md)
- [Agent instructions](AGENTS.md)
