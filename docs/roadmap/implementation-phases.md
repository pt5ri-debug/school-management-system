# Implementation Phases

> One phase at a time. Do not start the next phase without explicit approval. Each phase must end
> with passing lint, typecheck, tests, and build, plus documentation that matches the code.

## Phase 0 — Local-first foundation (current, complete)

**Goal:** a safe, runnable local application shell with tenant boundaries, bilingual infrastructure,
currency configuration, local documents, audit, backup, and CI.

Delivered:

- npm-workspaces monorepo with `apps/web`, `packages/shared`, `packages/i18n`,
  `packages/validation`.
- Next.js App Router with `/ar` and `/en`, RTL/LTR, locale cookie and language switcher.
- Next.js route handlers for health, readiness, status, attachment upload, and attachment retrieval.
- SQLite + Prisma 7 schema for Currency, Organization, OrganizationCurrency, Branch, BranchStage,
  AcademicYear, ExchangeRate, Attachment, AuditLog.
- Organization/branch scoping with foreign keys and composite uniqueness.
- Local attachment storage outside `public/`, SHA-256 metadata, and audit event.
- SQLite online backup with manifest, integrity verification, upload copy, and retention.
- Windows start/stop/backup batch entry points.
- GitHub Actions: install, format, lint, typecheck, tests, concurrency check, build.
- Documentation for architecture, requirements, deployment, data model, roadmap, and operations.

Explicitly not delivered in the original Phase 0: authentication, students, staff, attendance,
examinations, finance, accounting, payroll, portals, cloud, Docker, replication, synchronization.
Task 007 adds authentication as a separate foundation step below.

## Phase 0.5 — Concurrency and capacity validation (complete, conditional)

**Goal:** decide whether SQLite is adequate for 10–20 active LAN users before building business
modules.

Delivered:

- WAL mode, 5-second production busy timeout, short write transactions, and `BEGIN IMMEDIATE`
  guidance.
- `apps/web/lib/sqlite-retry.ts` with bounded retry for `SQLITE_BUSY` / `SQLITE_LOCKED`.
- Real lock-contention test proving a busy write is retried and succeeds.
- Synthetic 10/15/20-session mixed-workload harness in `apps/web/load-test/`.
- Verification of lost updates, duplicate invoices/payments, tenant-scope leakage, foreign keys,
  integrity, document counts, online backup, and restore.
- Evidence in `docs/testing/concurrency-load-tests.md`.

Outcome: SQLite is recommended for the current single-laptop 10–20-user profile. This is **not**
yet an authenticated application/business workload test.

## Phase 0.6 — Database finalization (Task 006, complete)

**Goal:** finalize the database decision, foundation schema, integrity controls, migration safety,
and backup/restore path before business modules.

Delivered:

- SQLite retained conditionally after evaluating local PostgreSQL.
- `ExchangeRate` historical configuration table with exact decimal text.
- Academic-year date check and one-active-year partial unique index.
- Composite branch-ownership foreign keys on attachments and audit logs.
- Append-only audit triggers.
- Verified restore script with explicit confirmation, safety backup, and post-restore checks.
- Daily Windows backup task scripts.
- Database decision, schema, data dictionary, constraints, multi-currency, migration, backup,
  restore, and test documentation.

Explicitly not delivered: identity, students, attendance, examinations, finance workflows,
accounting, payroll, portals, Windows laptop validation, or authenticated LAN load testing.

## Phase 0.7 — Authentication, authorization, and security foundation (Task 007, complete)

**Goal:** make the local application safe for real users before business modules.

Delivered:

- Local accounts, Argon2id password hashing, configurable password policy, lockout, and one-time
  password-reset tokens.
- Server-side sessions with hashed tokens, idle/absolute expiry, rotation, CSRF, and revocation.
- Permission-based RBAC with organization-scoped roles, multiple roles per user, and explicit
  branch access.
- Organization and branch isolation enforced on user, role, session, audit, and attachment routes.
- Append-only login attempts and organization-scoped security audit events.
- First-administrator bootstrap and a basic bilingual administration console.
- Authentication, authorization, session, CSRF, isolation, upload, and concurrency tests.
- Security documentation and test evidence.

Explicitly not delivered: MFA/SSO, email/SMS recovery, multi-organization identities, a break-glass
CLI, TLS termination, or student/guardian/staff/parent/student portal authorization.

## Phase 0.8 — User management and system administration (Task 008, complete)

**Goal:** let authorized administrators manage accounts, roles, permissions, branch access, account
status, and security activity without starting business modules.

Delivered:

- Account categories and optional username, employee number, default branch, and required password
  change.
- Minimal `PersonProfile` records and guardian/student profile links for future portal authorization.
- Branch-scoped user administration for actors without `allBranches`; organization-wide administration
  for authorized all-branch actors.
- Account create/update, activate/deactivate, lock/unlock, password reset, session revocation, role
  assignment, branch assignment, role copy/status, and audit activity.
- Bilingual admin dashboard, user list/detail, roles, permissions, branch access, sessions, audit
  log, and profile pages.
- Integration tests for branch isolation, profile ownership/type checks, anti-escalation, lifecycle,
  temporary-password enforcement, role copy/status, and dashboard/audit scoping.

Explicitly not delivered: student/guardian business records, attendance, examinations, finance,
accounting, HR, payroll, portals, MFA/SSO, email/SMS delivery, or multi-organization identities.

## Phase 1 — Academic structure and school configuration (Task 009, complete)

**Goal:** configure the school organization, branches, academic calendar, and class structure without
starting student, attendance, examination, or finance modules.

Delivered:

- Organization profile view and branch create/update with offered educational stages.
- Configurable educational stages and grades, with Arabic/English names and display order.
- Organization-wide academic years and terms, one active year, term date containment, and
  non-overlap validation.
- Branch classrooms, sections, and optional classroom assignment, with section capacity and
  branch-stage consistency checks.
- Academic calendar events that can be organization-wide or branch-specific.
- Per-branch working-day configuration for future timetable work.
- Permission codes, audit actions, service layer, REST route handlers, and bilingual admin pages.
- SQLite migration with composite tenant foreign keys, uniqueness, and check constraints.
- Integration tests for academic CRUD, isolation, date/capacity rules, and settings.

Explicitly not delivered: student enrollment, attendance, examinations, grading rules, timetable
generation, finance, accounting, payroll, portals, cloud, replication, or synchronization. Working
days are configuration only.

## Phase 1b — Remaining business configuration and onboarding (Task 013, complete)

**Goal:** complete the configuration surfaces that remain outside Task 009.

Delivered:

- Organization identity editing for English/Arabic names, default locale, and time zone.
- Branch time-zone configuration with nullable inheritance from the organization.
- Currency setup screens for the base currency, enabled currencies, precision (0–4), and rounding
  policy. The base currency cannot be disabled and every enabled code must be a supported ISO 4217
  currency.
- Organization-wide settings require all-branch access; branch-scoped users cannot change them.
- Authenticated audit events for organization and currency changes.
- Bilingual settings screens with RTL/LTR layout.
- Integration tests for settings reads/writes, base-currency protection, and cross-branch denial.

Explicitly not delivered:

- User onboarding for teachers, parents, and students. Account categories and profile links exist,
  but audience-specific onboarding follows the business modules that give each audience data.
- Currency precision by transaction type, exchange-rate selection, and financial transaction
  snapshots. These remain finance-phase decisions.

## Phase 2 — Student admission and enrollment (Task 010, complete)

**Goal:** core student affairs without finance or examinations.

Delivered:

- Admission application workflow from draft through approval or rejection.
- Atomic student/guardian creation and optional first enrollment.
- Student profiles, status history, guardian links, and document metadata.
- Enrollment, transfer, withdrawal, and re-admission history.
- Branch-scoped authorization, duplicate warnings, required documents, and audit events.
- Bilingual admin pages and permission-checked API routes.
- Tests for lifecycle, documents, duplicates, capacity rollback, concurrent last seat, and
  cross-branch isolation.

Explicitly not delivered in Task 010:

- Parent/student portal accounts and self-service.
- Bulk import/export.
- Health, medical, custody, biometric, or other special-category data.
- Attendance, examinations, grading, or finance.

Exit criteria met for the administrative workflow: student/guardian/enrollment data is tenant- and
branch-scoped, access is permission-checked, and cross-branch attempts are tested. Portal privacy and
bulk-import policies remain future decisions.

## Phase 3 — Attendance (Task 012, complete)

**Goal:** daily attendance with clear policy decisions.

Delivered:

- Branch attendance settings for school hours, late and early-departure thresholds, register
  completeness, reopening, absence thresholds, and internal notifications.
- One daily register per section and date, with expected students resolved from active enrollments.
- Present, absent, late, excused-absence, and early-departure statuses; bulk marking; submission;
  finalization; authorized reopening; and append-only correction history.
- Absence excuses with review, approval, rejection, and return-for-correction transitions. Approval
  does not erase the original absence.
- Working-day based reports by branch, grade, section, student, month, term, and year, with CSV
  export.
- Read-only linked-student attendance for guardians and students plus in-app notifications.
- Integration tests for lifecycle, finalization protection, non-working-day exceptions, branch
  isolation, excuses, reports, notifications, and linked-student visibility.

Explicitly not delivered in Task 012:

- Period or subject attendance. No accepted timetable/period model exists.
- External email, SMS, or push delivery.
- Legal absence, promotion, or jurisdiction-specific attendance rules.
- Offline synchronization or automatic cloud mirroring.

Exit criteria met for daily attendance: policy is branch configuration, corrections preserve
history, and working-day/calendar behavior is tested. Period attendance remains a future decision
after an approved timetable model.

## Phase 4 — Examinations and grading (Task 013, complete)

**Goal:** assessment structure and results, with school-approved grading rules.

Delivered:

- Organization-wide subjects and grading scales with non-overlapping percentage bands in basis
  points (0–10000).
- One exam per section, academic year, and code; optional term, period, assessment category, and
  grading scale.
- Branch-scoped exam periods and schedules with date, start time, duration, optional room, and an
  authorized term-exception reason.
- Draft → published → closed lifecycle with authorized reopening and a mandatory correction reason.
- Per-subject maximum and optional configured pass mark; marks are stored as exact integer
  hundredths, never floating point.
- Per-subject marks registers with expected/entered counts and draft, submitted, approved, returned,
  and locked states. Submission requires every expected mark; self-approval is denied by default.
- Per-student marks with present, absent, excused, and makeup status, optimistic version checks,
  append-only mark history, and append-only status history.
- Makeup records that preserve the original mark and require the same subject for the makeup mark.
- Weighted result batches with equal or score weighting, approved-register-only calculation,
  calculated/approved/published/locked/revoked/superseded states, and immutable publication
  snapshots.
- Examination reports for schedules, missing marks, absence/makeups, subject statistics, pass/fail,
  and student results, with CSV export.
- Read-only parent/student result views limited to linked students and published batches.
- Branch-scoped access, organization-wide settings restricted to all-branch actors, audit events,
  REST route handlers, bilingual admin pages, and integration tests.

Explicitly not delivered:

- Official pass/fail, promotion, retention, rank, or transcript rules. A configured pass mark is
  displayed only as a comparison and does not decide promotion.
- Report-card templates, printing, transcripts, a general parent/student portal, and external
  delivery.
- Moderation by a second marker, appeals, or jurisdiction-specific grading policy.
- Rubrics, competency frameworks, or period/timetable integration.
- Offline synchronization or automatic cloud mirroring.

## Phase 5 — Finance and accounting foundation (Task 014, implemented)

**Goal:** fees, payments, and currency-safe finance operations with exact money handling.

Implemented:

- Fee categories, fee items, payment methods, fee structures, and student fee assignments.
- Invoices, invoice lines, installments, payments, allocations, advances, and payment reversal.
- Discounts, refunds, invoice adjustments, and cashier sessions with approval workflows.
- Branch finance settings, academic-year finance configuration, document numbering, and audit
  events.
- Finance reports, CSV export, print templates, and read-only parent/student portal views.
- Integer minor units, organization base currency, exact exchange-rate snapshots, and deterministic
  rounding.
- Append-only database triggers and service-level status-transition validation.

Explicitly not implemented:

- Chart of accounts, journals, ledgers, trial balance, tax, payroll, or statutory reports.
- Cross-currency settlement between a payment and an invoice.
- Automatic exchange-rate feeds, payment gateways, bank reconciliation, or cheque clearing.
- Accounting, tax, and refund policy rules. These require school/accountant approval.
- Cloud/local synchronization or offline-first operation.

Exit criteria met for the operational scope:

- Monetary calculations and rounding are covered by unit tests.
- A finance workflow test covers invoice generation, issue, payment allocation, idempotency,
  reversal, and duplicate-invoice prevention.
- Historical transactions retain their exchange-rate snapshot.
- Financial audit events and access controls are implemented.

## Phase 5b — Library management (Task 015, implemented)

**Goal:** integrated branch library operations with catalog, circulation, reservations, incidents,
and finance-safe charges.

Implemented:

- Branch library settings, bilingual catalog records, physical copies, barcodes, shelf locations,
  condition/status history, and organization-wide catalog vocabulary.
- Student and staff borrowers with eligibility checks, borrowing limits, suspension, and optional
  active-enrollment enforcement.
- Checkout, return, renewal, and reservation queues with transactional copy status changes and
  partial unique indexes preventing duplicate active loans and reservations.
- Lost, damaged, overdue, and other incidents with investigation, resolution, waiver, copy
  withdrawal/restoration, and configurable charge generation.
- Charge approval through the finance service layer, creating one idempotent invoice with the finance
  exchange-rate snapshot.
- Bilingual admin pages, read-only linked-student pages, permission-checked REST routes, and CSV
  reports.
- Integration coverage for configuration, catalog/copy registration, checkout, return, incidents,
  charges, and invoice creation.

Explicitly not implemented:

- Barcode scanner/RFID integration, digital content, external library protocols, inter-library
  loans, or acquisition orders.
- Depreciation, accounting entries, or tax treatment for library assets and charges.
- Offline operation or cloud/local synchronization.

## Phase 6b — Role-based dashboard workspaces and owner portal (Task 027, implemented)

**Goal:** give every authenticated role a permission-aware starting workspace without duplicating
business modules or creating a second analytics store.

Implemented:

- Permission-filtered workspace definitions and live, read-only workspace summaries for student
  affairs, academic, HR, payroll, finance, library, transportation, procurement, inventory/assets,
  facilities, communications, reporting, documents, general administration, and self-service.
- Owner portal across authorized branches with executive cards, branch student comparison,
  data-quality checks, follow-up requests, and published announcements.
- System-administration workspace with version, migration status, health, backup, database,
  storage, user summary, and audit counts.
- Global search limited by permission and branch, covering students, employees, user accounts,
  invoices, documents, and library catalog titles.
- Per-user dashboard preferences for widget selection, order, and default branch, with server-side
  validation and audit.
- Bilingual navigation, breadcrumbs, account page, and dashboard labels.

Explicitly not implemented:

- Admin-managed role layouts, drag-and-drop widget builder, or materialized analytics.
- Financial statements, profit/tax calculations, payroll payments, or per-branch financial
  allocation.
- Real-time push, external notifications, or cloud synchronization.

## Phase 6 — Portals and notifications

**Goal:** role-specific experiences for parents, students, teachers, and staff.

Candidate scope:

- Parent/student portal with scoped access to attendance, results, invoices, and documents.
- Teacher workspace for attendance, marks, and class information.
- Notifications (in-app/email/SMS decisions) with consent and privacy rules.
- Localization and accessibility review.

Exit criteria:

- Portal access is authorized per guardian/student relationship.
- Notification content does not leak other students' data.
- Privacy and consent requirements are approved.

## Phase 7 — Operations hardening

**Goal:** production readiness for a school-owned Windows laptop.

Candidate scope:

- Backup encryption, off-device retention, and restore drills.
- Monitoring, log rotation, disk-space alerts, and support runbooks.
- Upgrade/rollback rehearsal.
- Windows service or scheduled-task operation if approved.
- Disaster recovery and data-retention policy.
- Repeat the 10/15/20-session workload on the target Windows 11 laptop against real authenticated
  student, attendance, invoice, payment, report, and upload endpoints.
- If SQLite fails the real workload, evaluate the simplest dependable local PostgreSQL installation.

Exit criteria:

- Restore drill succeeds from an off-device backup.
- Support runbook is tested by a non-developer.
- Security and privacy review completed.

## Deferred architecture decisions

- Multi-organization identity model.
- MFA/SSO and email/SMS recovery.
- Break-glass recovery for the last administrator.
- TLS termination on the LAN.
- Student/guardian identity and privacy retention.
- Academic calendar per branch vs. organization.
- Grading, promotion, legal, tax, and accounting rules by jurisdiction.
- Exact money representation (integer minor units vs. decimal strings).
- Exchange-rate source and snapshot fields.
- Backup encryption and off-device retention.
- Cloud or multi-site synchronization, if ever approved. This must be a separate design; do not
  assume offline-first or bidirectional sync exists.
