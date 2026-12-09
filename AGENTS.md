# AGENTS.md — School Management System

This file is the persistent engineering guide for agents working in this repository. Read it before
changing code.

## Project identity

A bilingual (Arabic/English) school management and student affairs system for Kindergarten,
Primary, Preparatory, and Secondary stages. The current deployment target is **local-first**: one
Windows 11 laptop runs a single Next.js application and stores data in a local SQLite database,
with browser access from the school LAN.

**Current phase: Phase 0 foundation plus Task 007 authentication, Task 008 user management,
Task 009 academic structure, Task 010 student admission/enrollment, Task 011 student affairs and
records management, Task 012 attendance management, Task 013 settings/examination lifecycle,
Task 014 finance workflows, Task 015 library management, Task 016 transportation management,
Task 017 human resources and staff management, Task 018 payroll and employee compensation,
Task 019 procurement, inventory, warehouses, and fixed assets, Task 020 facilities, maintenance,
inspections, and work orders, Task 021 school communications, announcements, and notification
management, Task 022 reporting, analytics, and executive dashboards, Task 023 document management,
Task 024 system settings and localization, Task 025 system monitoring, audit, and operational
health, Task 027 role-based dashboard workspaces and owner portal, and the owner executive authority
approval center (direct approval, rejection, return, delegation, budget approvals and transfers,
decisions, oversight, reports, and history).**
Daily attendance, absence excuses, attendance reports, organization/currency settings, subjects,
grading scales, exam periods, assessment categories, schedules, mark registers, makeups, weighted
result batches, publication, CSV reports, read-only parent/student result views, finance workflows,
library circulation, transportation operations, HR records, contracts, staff attendance, leave,
evaluations, training, documents, HR letters, and payroll calculation, payslips, and payment
preparation, procurement/inventory/fixed-asset operations, facilities/maintenance operations,
document management, and central system settings/localization exist. Do not implement period attendance, official grading/promotion rules, report
cards, transcripts, accounting, tax, payroll payment confirmation, finance-ledger payroll posting,
external messaging, or general portal business modules without explicit approval. Do not proceed to
the next phase automatically.

## Active architecture

- `apps/web`: Next.js App Router application. Server-side route handlers replace the former NestJS
  API.
- `apps/web/lib/admissions`: admission, direct student registration, student, guardian, document,
  and enrollment services.
- `apps/web/components/admissions`: bilingual admission, registration, guardian-link, and student
  action components.
- `apps/web/lib/student-affairs`: requests, transfers, withdrawals, clearance, re-admissions,
  official documents, administrative notes, reports, and settings services.
- `apps/web/components/student-affairs`: bilingual student affairs forms and action controls.
- `apps/web/lib/attendance`: daily registers, records, corrections, excuses, settings, reports,
  notifications, and linked-student visibility services.
- `apps/web/components/attendance`: bilingual attendance forms, record editor, action buttons, and
  CSV download control.
- `apps/web/lib/configuration`: organization and currency settings services.
- `apps/web/components/configuration`: bilingual currency settings form.
- `apps/web/lib/settings`: central organization/branch/branding/localization/printing configuration,
  numbering schemes, reference data, business translation overrides, user preferences, configuration
  history, validation, and safe import/export.
- `apps/web/components/settings`: bilingual settings shell, organization/branch forms, localization
  and regional display, currency, numbering, reference data, modules, security/backup status,
  history, preferences, and import/export controls.
- `apps/web/lib/exams`: subjects, grading scales, exam periods, categories, schedules, mark
  registers, makeups, weighted result batches, publication snapshots, reports, and CSV export.
- `apps/web/components/exams`: bilingual mark-entry, register workflow, and result controls.
- `apps/web/lib/finance`: fee configuration, invoices, payments, discounts, refunds, adjustments,
  cashier sessions, reports, and the library-charge invoice bridge.
- `apps/web/components/finance`: bilingual finance forms, tables, cashier, and report controls.
- `apps/web/lib/library`: branch library settings, catalog, copies, borrowers, circulation,
  reservations, incidents, charges, reports, and linked-student visibility services.
- `apps/web/components/library`: bilingual library forms, action controls, status pills, and tables.
- `apps/web/lib/transportation`: branch transportation settings, fleet, staff assignments, routes/stops,
  subscriptions, trips/movements, incidents, fee rules/charges, reports, and linked-student visibility.
- `apps/web/lib/owner`: owner settings, explicit authority grants, approval categories/limits,
  approval requests/actions/executions, finance budget approvals and transfers, owner decisions,
  delegations, oversight, reports, and history services.
- `apps/web/components/owner`: bilingual owner approval center, budget, decision, delegation,
  authority, settings, oversight, and report controls.
- `apps/web/lib/monitoring`: health checks, database/storage/backup diagnostics, sanitized errors,
  performance aggregates, operational alerts, maintenance mode, audit review, and diagnostics.
- `apps/web/components/monitoring`: bilingual monitoring dashboard and operational controls.
- `apps/web/components/transportation`: bilingual transportation admin tabs, forms, action controls,
  and tables.
- `apps/web/lib/reporting`: permission-filtered report catalog, custom data sources, saved
  definitions, exports, schedules, data-quality checks, reporting audit, and executive dashboard
  aggregation. Reporting is read-only and never writes source module tables.
- `apps/web/components/reporting`: bilingual reporting admin shell, catalog, custom builder, saved
  reports, schedules, export history, data-quality, and audit views.
- `apps/web/lib/dashboard`: permission-filtered workspace definitions, personal dashboard preferences,
  workspace snapshots, owner-portal aggregation, system administration summary, and global search.
- `apps/web/components/dashboard`: admin sidebar, breadcrumbs, global search form, and dashboard
  personalization controls.
- `apps/web/lib/communications`: announcements, server-resolved audiences, notification ledger and
  preferences, events/reminders, communication requests, templates, reports, attachments, and audit.
- `apps/web/components/communications`: bilingual admin tabs, announcement/event/request/template
  forms, reports/settings panels, and the shared notification center.
- `apps/web/lib/facilities`: facility registry, restrictions, availability, maintenance requests,
  work orders, preventive plans, inspections, contractors/contracts, costs, reports, and documents.
- `apps/web/components/facilities`: bilingual facilities/maintenance admin shell and forms.
- `apps/web/lib/procurement`: branch procurement settings, suppliers, catalog, warehouses, purchasing,
  receiving, stock control, stocktaking, fixed assets, reports, documents, and CSV export.
- `apps/web/components/procurement`: bilingual procurement/inventory/asset admin tabs and forms.
- `apps/web/lib/payroll`: payroll settings, components, salary structures, versioned employee
  salaries, calculation, periods, adjustments, payslips, payment preparation, reports, portal, and
  page authorization.
- `apps/web/components/payroll`: bilingual payroll admin shell, panels, and employee self-service
  portal.
- `apps/web/lib/hr`: HR settings, employees, contracts, assignments, staff attendance, leave,
  performance, training, requests, letters, teacher data, reports, self-service, and page auth.
- `apps/web/components/hr`: bilingual HR admin and employee self-service components.
- `packages/shared`: domain constants and types (school stages, money helpers, tenant helpers,
  health types).
- `packages/i18n`: Arabic and English dictionaries, locale detection, direction helpers.
- `packages/validation`: shared Zod schemas.
- SQLite through Prisma 7 and `@prisma/adapter-better-sqlite3` / `better-sqlite3`.
- Local filesystem attachments under `UPLOAD_DIR`, outside `public/`.
- Local backups under `BACKUP_DIR`, with a manifest and integrity verification.
- Recommended `SchoolData/` layout for database, documents, backups, and logs, configurable through
  environment variables.
- `HOST`/`PORT` launcher with a loopback default. Authentication is implemented; LAN binding is
  allowed on a trusted private network, but plain HTTP is not transport-encrypted.
- `legacy/`: archived PostgreSQL/NestJS/Docker stack. It is not built, tested, or deployed. Do not
  copy it back into the active tree without an approved architecture decision.

Cloud hosting, Docker, a separate API server, PostgreSQL, dual-primary replication, and automatic
synchronization are **not** implemented. A local installation is standalone, not an offline replica
that syncs later. Never claim synchronization or offline-first operation exists.

## Commands

Run from the repository root unless noted.

```bash
npm ci                         # install from package-lock.json
npm run build:packages         # build shared, i18n, validation
npm run db:setup               # prisma generate + migrate deploy
npm run dev                    # development server, HOST/PORT defaults 127.0.0.1:3000
npm run build                  # production build
npm run start                  # production server, HOST/PORT defaults 127.0.0.1:3000
npm run lint
npm run typecheck
npm run test
npm run test:sqlite
npm run test:concurrency
npm run test:load -- --users 10,15,20 --iterations 1000
npm run format:check
npm run backup
npm run verify:backup
npm run restore -- --backup <folder> --confirm RESTORE
```

Windows operators use `Start-School-System.bat`, `Stop-School-System.bat`,
`Backup-School-Data.bat`, and `Restore-School-Data.bat`. The PowerShell implementations live in
`scripts/windows/`. The optional
`configure-lan-firewall.ps1` requires an explicit `-AllowAuthenticated` acknowledgement and creates
a Private-profile, LocalSubnet-only rule; it is not run automatically.

## Coding standards

- TypeScript strict mode is enabled. Do not weaken `strict`, `noUncheckedIndexedAccess`, or
  `noImplicitOverride`.
- Keep code modular. Prefer small functions and focused modules. Do not introduce microservices.
- Server-only code must not be imported by client components. `lib/db.ts`, `lib/storage.ts`,
  `lib/attachments.ts`, `lib/audit.ts`, and `lib/security/*` import `server-only` where applicable.
- Use the `@/` alias inside `apps/web`; use package names (`@sms/shared`, etc.) across packages.
- Follow existing formatting: single quotes, semicolons, trailing commas, print width 100.
- Do not add comments that restate code. Add comments only for non-obvious invariants, security
  boundaries, or deliberate trade-offs.
- Use the shared `@sms/validation` schemas for locale, ISO 4217, UUID, and decimal-string checks.
- Keep route handlers thin: validate input, call a service, map known errors to safe HTTP responses,
  and never leak stack traces, filesystem paths, or secrets.

## Library module conventions

- A `Library` belongs to exactly one organization and branch. Copies, borrowers, loans, reservations,
  incidents, and charges carry both `organization_id` and `branch_id`; never trust a client branch
  id without `requireBranch`/`assertBranchAccess`.
- Catalog titles, authors, publishers, categories, and keywords are organization-wide. Physical
  copies are branch-owned. A title can have copies in several branches.
- Library money uses integer minor units and the configured currency code. Approved library charges
  are converted into finance invoices only through `createLibraryChargeInvoice`; never write invoice
  rows directly from the library module. Finance owns exchange-rate snapshots and rounding.
- Circulation changes copy status and writes status history in one transaction. Loan, renewal,
  status-history, incident, and charge rows are append-only. Use the partial unique indexes and
  service checks; do not add a second active loan for the same copy.
- Do not hard-code borrowing limits, fine amounts, reservation holds, or eligibility rules. They are
  branch library settings configured by administrators.
- Library pages and routes use the `library.*` permission codes. Linked-student library views are
  read-only and limited to the same guardian/student relationship rules as attendance and results.

## Procurement, inventory, and fixed-asset conventions

- Procurement settings, suppliers, warehouses, stock, issues, transfers, adjustments, stock counts,
  assets, and documents are branch-scoped. Categories, units, items, and asset categories are
  organization-wide. Resolve branch access with `requireBranch`/`accessibleBranchIds`.
- All money is stored as integer minor units with an ISO 4217 code. Validate the currency against the
  organization's enabled currencies. Do not add a second currency or exchange-rate mechanism.
- Posting receipts, issues, transfers, adjustments, and stock counts must be transactional and
  status-locked. Movement, assignment, maintenance, audit, disposal, and procurement event rows are
  append-only.
- Do not write finance invoices, payments, ledger entries, depreciation, or tax rows from this
  module. A future finance bridge must call the finance service and preserve its exchange-rate
  snapshot.
- Stock valuation and unit costs require `inventory.valuation.view`. Do not expose them in general
  stock, transfer, adjustment, or movement responses.
- Report access is split: inventory/procurement reports use `inventory.report.view` and
  `inventory.report.export`; asset reports use `assets.report.view` and `assets.report.export`.
- Do not add supplier portals, barcode hardware, cloud services, offline synchronization, or
  automatic depreciation without an approved design.

## Facilities and maintenance module conventions

- Facilities, restrictions, maintenance requests, work orders, preventive plans, inspections,
  contracts, teams, and documents are branch-scoped. Resolve access with `requireBranch`; never trust
  client organization or branch identifiers.
- Facility restrictions are a safety gate. An active `UNSAFE` restriction blocks direct availability
  changes. Clearing a restriction needs `facilities.restrictions.clear` and a written reason.
- Work-order, request, inspection, and contract transitions are explicit maps. Do not add ad-hoc
  status writes. History and event tables are append-only.
- Safety-critical work cannot be verified without a passed linked inspection or an authorized
  exception reason. Keep the verifier separate from the creator when configured.
- Spare parts go through procurement `createStockIssue`. Maintenance costs use integer minor units
  and an enabled organization currency. Never write stock, invoice, payment, or exchange-rate rows
  directly from the facilities module.
- Suppliers, employees, classrooms, departments, and fixed assets are referenced, never duplicated.
- All `facilities.*` and `maintenance.*` permission codes must be granted to the system
  `administrator` role by migration. Other roles are granted explicitly.
- Do not add IoT sensors, GPS, cloud notifications, predictive maintenance, payroll, or accounting
  behavior without an approved design.

## Owner executive authority conventions

- Owner authority is explicit. A permission such as `owner.approval.decide` is not sufficient
  without an active `OwnerAuthorityGrant` or an active, in-scope delegation.
- Resolve owner and delegate authority from the database. Never trust a client-supplied approver,
  delegate, branch, category, limit, or amount.
- Every approval action, execution, decision event, and budget event is append-only. Preserve
  before/after status, actor, reason, timestamp, and delegation context.
- Segregation of duties is on by default. Self-approval requires an explicit setting and a recorded
  exception reason. Do not bypass it in route handlers.
- Budget approvals, revisions, expenditure commitments, and transfers update `finance_budgets`,
  `finance_budget_lines`, and their events in one transaction. Do not write invoice, payment, or
  exchange-rate rows from the owner module.
- Confidential categories (salary and bonus changes) require
  `owner.approval.confidential.view`. The requester may read their own request; other users may not.
- Owner decisions are immutable after issue. Acknowledgement and completion are recorded as events;
  do not overwrite issued content.
- Owner pages and routes use `owner.*` permission codes. Keep the approval center bilingual and
  RTL/LTR aware.

## Transportation module conventions

- Transportation rows are branch-scoped and carry `organization_id` and `branch_id`. Resolve branch
  access with `requireBranch`/`accessibleBranchIds`; never trust client organization scope.
- Settings are branch and academic-year data. Do not hard-code service days, periods, capacity,
  approval, cancellation, suspension, or reconciliation rules.
- Trip stops and the trip roster are immutable snapshots. Do not update them after the trip leaves
  `PLANNED`; record movements instead.
- Movement events, subscription history, vehicle status history, incident history, and audit rows are
  append-only. Unique indexes prevent duplicate active subscriptions, roster rows, movements, and
  finance handoffs.
- Transportation money uses integer minor units and an ISO 4217 code. Approved charges call
  `createTransportationChargeInvoice`; never write invoice, payment, or exchange-rate rows directly.
- Transportation pages and routes use `transportation.*` permission codes. Linked-student views are
  read-only and limited to the same guardian/student relationship rules as attendance and results.
- Do not add GPS tracking, driver mobile apps, parent push notifications, route optimisation, or
  offline synchronization without an approved design.

## HR module conventions

- HR rows are branch-scoped unless they are organization-wide configuration. Resolve branch access
  with `requireBranch`/`accessibleBranchIds`; never trust client employee, manager, reviewer, or
  department identifiers.
- `User` is authentication. `HrEmployee` is employment. Link them explicitly through `userId`; do
  not create a second login or duplicate employee record for teachers.
- Employee numbers, departments, job titles, grades, employment types, statuses, schedules, leave
  types, and policies are configuration. Do not hard-code school-specific values.
- Employment assignments, status history, contract events, attendance corrections, leave history,
  evaluation approvals, letter events, and audit rows are append-only. Preserve prior employment
  details when an employee changes branch, department, title, or contract.
- Confidential notes and final evaluation detail require dedicated permissions. Salary and
  compensation live in the payroll module, not in general HR employee records.
- Employee documents use the existing attachment storage outside `public/`; do not create a second
  document store or expose storage paths.
- HR pages and routes use the `hr.*` permission codes. Self-service routes are limited to the
  authenticated user's linked employee record.

## Payroll module conventions

- Payroll rows are branch-scoped and carry `organization_id` and `branch_id`. Resolve branch access
  with `requireBranch`/`accessibleBranchIds`; never trust client organization or branch scope.
- Salary assignments are versioned. Do not overwrite prior salary, department, branch, or contract
  history. Closing a prior assignment uses the day before the new effective date.
- Payroll calculation is deterministic from the effective salary snapshot, approved staff
  attendance, approved leave, approved adjustments, and branch policy. Missing attendance is not
  absence. Rounding and rates are configuration, not hard-coded legal rules.
- Payroll period transitions are explicit. Separation of duties is configurable. Finalization
  creates payslips and writes period, entry, payslip, and audit rows in one transaction.
- Payslips are immutable snapshots. Reprints, cancellations, supersessions, adjustments, payments,
  and audit rows are append-only.
- Payroll money uses integer minor units and the organization currency configuration. Store an
  immutable exchange-rate snapshot when payroll currency differs from the base currency.
- Payment batches are preparation records. Do not mark them paid, create finance ledger rows, or
  claim payment confirmation without a separately approved finance-posting task. Use the existing
  finance service boundary for any future posting.
- Payroll pages and routes use `payroll.*` permissions. Salary, payslip, payment, and report data are
  confidential. Self-service is limited to the authenticated user's linked employee record.
- Do not add tax, social insurance, end-of-service benefits, bank integration, or payroll advances
  without an approved task and documented policy.

## Document management conventions

- `DocumentCategory` is organization-wide. `Document`, `DocumentVersion`, `DocumentTag`,
  `DocumentAssociation`, `DocumentApproval`, `DocumentRetentionEvent`, and `DocumentAccessLog` are
  tenant-owned; documents may be organization-wide or branch-scoped.
- Files use the existing `Attachment` and `lib/storage.ts` pipeline. Never store document bytes in
  the database, under `public/`, or outside `UPLOAD_DIR`.
- A document is visible only through branch access plus one of: document-management authority,
  `documents.confidential.view` for confidential/sensitive categories, or at least one accessible
  associated business record. Cross-organization identifiers return 404.
- Versions are immutable. Restoring an old version creates a new version; never overwrite or delete
  an existing version through ordinary workflows.
- Lifecycle transitions use the explicit map in `lib/documents/constants.ts`. Approval respects the
  configured separation of duties. Disposal requires a reason, no legal hold, and the dedicated
  permission; it preserves metadata and audit history.
- Document money or financial data must stay in the finance module. Documents only link to finance
  records through `DocumentAssociation`.
- Document routes use `documents.*` permissions. Mutations require `assertSameOrigin` and
  `assertCsrf`. Downloads and previews write both an access log and an audit event.
- Do not add OCR, cloud storage, external sharing links, automatic disposal, or a second letter
  generation engine without an approved design.

## Data and tenancy rules

- Every tenant-owned row must be reachable from exactly one `Organization`.
- Branch-scoped rows must also carry `branch_id`. Verify that the branch belongs to the same
  organization before writing.
- Never trust a client-provided `organizationId` or `branchId` as authorization. Protected routes
  must resolve organization and branch access from the authenticated `AuthContext`.
- Composite uniqueness is deliberate: branch codes and academic-year names are unique per
  organization, not globally.
- Roles are organization-scoped. `UserRole` and `UserBranchAccess` use composite organization
  foreign keys. `allBranches` still requires the branch to belong to the user's organization.
- Cross-branch access is explicit through `UserBranchAccess` or the `allBranches` flag. Do not add
  hardcoded role-name authorization.
- User administration is branch-scoped for actors without `allBranches`: list, detail, update,
  lock, password-reset, session, and profile operations must reject accounts outside the actor's
  branches as not found.
- `PersonProfile` remains an identity-linking record. Task 010 adds separate `Student`, `Guardian`,
  `AdmissionApplication`, `AdmissionApplicationDocument`, `StudentEnrollment`, and transfer records.
  Do not add health or other special-category fields without an approved privacy design.
- Admission, student, guardian, document, and enrollment rows are branch-scoped. Every read/write
  must use `accessibleBranchIds` or `assertBranchAccess`; cross-organization identifiers return 404
  and unauthorized branches return 403.
- Student approval, guardian creation, and optional enrollment happen in one transaction. A full
  section must roll back the entire approval; never leave a student created without the requested
  enrollment.
- Student affairs rows are branch-scoped. Requests, transfers, withdrawals, re-admissions,
  official documents, and administrative notes must resolve branch access from the session and
  return 404 for cross-organization identifiers.
- Request, transfer, withdrawal, and re-admission transitions are explicit maps. Do not add ad-hoc
  status writes; rejection requires a reason and history tables are append-only.
- Issued official documents are immutable source snapshots. Only status, reprint count, and
  revocation metadata may change, and every change writes an event.
- Confidential notes require `student-affairs.confidential.view`; never include them in aggregate
  reports or CSV exports.
- Do not add student health data or other special-category personal data. Admission document
  categories are configurable but must remain identity/school records unless a privacy design is
  approved.

## Money and currency rules

- Never store monetary amounts as JavaScript floating-point numbers.
- Phase 0 stores currency and historical exchange-rate configuration. Future monetary columns must
  use integer minor units or exact decimal strings, never `FLOAT`/`REAL`.
- `ExchangeRate.rate` is exact decimal text. Future financial transactions must store an immutable
  exchange-rate snapshot (source currency, target currency, rate, timestamp, and policy) at
  transaction time. Do not rely on a mutable current-rate table.
- Do not invent tax, accounting, grading, or legal rules. Record them as decisions required later.
- ISO 4217 alphabetic codes are three uppercase letters. The database currency table is the
  authoritative enabled-currency reference.

## Security rules

- Never commit `.env`, secrets, tokens, passwords, database files, uploads, backups, or real school
  data.
- Never log secrets, credentials, full connection strings, student data, or attachment contents.
- Keep uploads outside `public/`. Validate MIME type, size, and filename. Never trust the original
  filename as a path.
- Authentication and permission-based authorization are implemented. Keep the default loopback
  bind unless a trusted private LAN is intended. Plain HTTP is not encrypted; use HTTPS or a trusted
  network. Do not expose the application port to the public internet.
- Every protected route must use `requireAuth`, `requirePermission`, or `requireAnyPermission`.
  Unsafe cookie-authenticated routes must call `assertSameOrigin` and `assertCsrf`.
- Never trust a client-supplied `organizationId`, `branchId`, role name, or permission. Resolve them
  from the session and database.
- Passwords must use Argon2id through `lib/security/password.ts`; never store or log plaintext.
- Do not add default passwords, hidden bypasses, or hardcoded administrator credentials.
- Use parameterized database access through Prisma. Do not concatenate SQL with user input.
- Do not weaken security headers, cookie flags, `server-only` guards, or audit append-only triggers
  without a documented reason and tests.
- Every new permission must be granted to both the legacy `ADMIN` role code and the bootstrap
  `administrator` role code, or repaired by a later migration. First-run setup grants all existing
  permissions to `administrator`; migrations must not leave existing administrators behind.
- Do not run unverified scripts from repository context that modify package registries or system
  configuration.

## Testing requirements

- Add or update tests for every behavior change.
- Unit tests: Vitest. Route tests import the route handler and call it with a real `Request`.
- Integration tests: apply the real SQLite migration to a temporary database; do not mock Prisma or
  SQLite.
- Keep tests deterministic and isolated. Use temporary directories and clean them up.
- Cover tenant isolation, foreign keys, validation failures, attachment access boundaries, audit
  events, academic-year invariants, admission/enrollment lifecycle, duplicate warnings, document
  review, atomic capacity rollback, concurrent last-seat approval, exchange-rate checks, migration
  preservation, and backup/restore integrity when changing those areas.
- Security tests must cover authentication, session rotation/expiry/revocation, CSRF, RBAC escalation,
  organization/branch isolation, upload authorization, and concurrent sessions when changing those
  areas. Task 008 tests are in `apps/web/tests/security/user-management.test.ts`. Task 010 tests are
  in `apps/web/tests/admissions/admission-enrollment.test.ts`. Task 011 tests are in
  `apps/web/tests/student-affairs/student-affairs.test.ts`. Task 012 tests are in
  `apps/web/tests/attendance/attendance.test.ts`. Task 013 tests are in
  `apps/web/tests/exams/exams.test.ts`, `apps/web/tests/exams/exam-management.test.ts`, and
  `apps/web/tests/academic/configuration.test.ts`. Task 024 tests are in
  `apps/web/tests/settings/system-settings.test.ts`.
- Facilities tests are in `apps/web/tests/facilities/facilities-maintenance.test.ts`. Never use
  `prisma migrate reset` or `db push` against school data. Test migrations on a disposable
  database and preserve existing rows.
- Run `npm run lint`, `npm run typecheck`, `npm run test`, `npm run test:concurrency`, and
  `npm run build` before opening a pull request. Run `npm run test:load -- --users 10,15,20
--iterations 1000` when changing database concurrency, locking, transactions, or financial
  idempotency behavior.
- Do not claim a feature is implemented if its test or runtime path has not been exercised.

## Branch and pull-request workflow

- `main` is protected by convention. Never commit directly to `main`.
- Create a feature branch from `main`, for example `phase-0-local-first` or
  `architecture/local-first-sqlite`.
- Keep one logical change per pull request. Do not mix Phase 0 foundation work with Phase 1
  business modules.
- Update documentation and `.env.example` when behavior or configuration changes.
- Open a pull request to `main`; do not merge it unless the user explicitly says **"قم بالدمج"**
  (merge). A normal "looks good" is not merge approval.
- Before pushing, inspect `git status` and `git diff` for generated files, secrets, and scope
  creep.

## Phase discipline

- Implement one phase at a time.
- Phase 0 is foundation plus Task 007 authentication, Task 008 user management, Task 009 academic
  structure, and Task 010 admission/enrollment: monorepo, local app shell, i18n, tenant/currency
  schema, health routes, local documents, audit, backup, tests, local accounts, sessions, RBAC,
  account categories, academic configuration, student admission, direct registration, guardians,
  guardian linking, documents, enrollment, transfers, and branch-scoped administration.
- Task 013 completes the Phase 1b settings surface and the examination lifecycle: periods,
  categories, schedules, marks registers, makeups, weighted result batches, publication, reports,
  and read-only parent/student result views. Phase 5 (finance and accounting) and later require
  explicit user approval. Period attendance requires an approved timetable/period design. Official
  pass/fail, promotion, retention, rank, report-card, and transcript rules remain unapproved
  decisions.
- When a requirement is ambiguous or school-specific, record it as an open decision rather than
  inventing a rule.

## Known Phase 0 limitations

- Authentication and authorization exist, but one user belongs to one organization; multi-org
  identities, MFA, SSO, email recovery, and a break-glass CLI are not implemented.
- Student admission, guardian, document, enrollment, student-affairs, daily attendance, and the
  examination lifecycle exist. Staff/HR, period attendance, official grading/promotion, report
  cards, transcripts, finance, and accounting modules do not.
- Exchange-rate configuration exists, but transaction-level exchange-rate snapshots and financial
  transactions do not.
- No cloud deployment, Docker runtime, replication, or synchronization.
- One application instance is assumed for writes; SQLite WAL supports concurrent readers and
  short serialized writes, not horizontally scaled writers.
- The default bind is loopback-only. LAN clients authenticate, but plain HTTP is not encrypted;
  use a trusted private network or an approved HTTPS terminator.
- The synthetic 10/15/20-session database benchmark passed, but it is not an authenticated
  application or business-module load test. Do not claim the school deployment is ready until the
  real authenticated endpoints pass on the target Windows laptop.
- The dashboard and owner portal are read-only aggregations. They do not create financial
  statements, payroll calculations, or a materialized analytics store. Windows 11 and physical LAN
  validation of Task 027 remain **NOT TESTED** unless recorded in `docs/dashboard/test-results.md`.

## Documentation map

- `README.md` — setup, commands, environment, operations.
- `docs/architecture/local-first-architecture.md` — current local-first architecture.
- `docs/architecture/architecture-migration.md` — legacy-to-local migration record.
- `docs/architecture/architecture.md` — system structure and boundaries.
- `docs/requirements/requirements.md` — Phase 0 requirements and acceptance criteria.
- `docs/security/*` — authentication, password policy, sessions, RBAC, isolation, LAN security,
  audit logging, and first-administrator setup.
- `docs/testing/security-test-results.md` — Task 007 test evidence.
- `docs/architecture/deployment-strategy.md` — local-only deployment and limitations.
- `docs/database/final-database-decision.md` — final Task 006 database decision.
- `docs/database/database-selection.md` — SQLite evidence and decision.
- `docs/database/schema-overview.md` — actual and deferred schema.
- `docs/database/data-dictionary.md` — actual columns and types.
- `docs/database/constraints-and-indexes.md` — constraints, triggers, indexes.
- `docs/database/multi-currency-data-integrity.md` — exact money and rate rules.
- `docs/database/migration-strategy.md` — migration and recovery procedure.
- `docs/database/data-model-decisions.md` — schema, money/currency, concurrency and idempotency
  decisions.
- `docs/deployment/windows-installation.md` — Windows install and first run.
- `docs/deployment/lan-configuration.md` — safe LAN/firewall configuration.
- `docs/operations/backup-policy.md` — backup schedule, retention, integrity.
- `docs/operations/database-restore.md` — guarded restore procedure.
- `docs/operations/backup-and-restore.md` — backup, verification, restore.
- `docs/operations/startup-and-shutdown.md` — Windows lifecycle.
- `docs/testing/concurrency-test-plan.md` — required concurrency scenarios.
- `docs/testing/database-integrity-test-plan.md` — integrity test matrix and status.
- `docs/testing/concurrency-load-tests.md` — workload methodology, evidence, and database
  recommendation.
- `docs/testing/concurrency-test-results.md` — Task 006 actual results.
- `docs/dashboard/*` — role-based workspaces, owner portal, personalization, security, limitations,
  and test evidence.
- `docs/monitoring/*` — monitoring overview, audit integrity, operational health, backups and
  storage, alerts and maintenance, confidentiality, test results, and known limitations.
- `docs/documents/*` — Task 023 document management overview, lifecycle, categories, storage,
  retention, access, routes, backup, tests, and limitations.
- `docs/hr/hr-management-overview.md` — HR module scope and architecture.
- `docs/hr/employee-records-and-lifecycle.md` — employee records and lifecycle.
- `docs/hr/contracts-and-assignments.md` — contracts and organizational assignments.
- `docs/hr/staff-attendance.md` — staff attendance and corrections.
- `docs/hr/leave-and-permission-workflows.md` — leave and permission workflows.
- `docs/hr/performance-and-training.md` — performance and training.
- `docs/hr/confidentiality-and-permissions.md` — HR permissions and confidential data.
- `docs/hr/payroll-integration-boundary.md` — payroll boundary and future integration.
- `docs/hr/hr-test-results.md` — Task 017 test evidence.
- `docs/hr/known-limitations.md` — HR limitations and local verification.
- `docs/communications/*` — communications overview, announcements/audiences, notification center,
  events/requests, templates/reporting, security, integrity/concurrency, testing/deployment, and
  known limitations.
- `docs/facilities/*` — facilities registry, requests, work orders, preventive maintenance,
  inspections, contracts, reports, security, and test results.
- `docs/reporting/*` — reporting overview, catalog and data sources, executive dashboard, saved
  reports and filters, exports and scheduling, data quality and audit, security, performance,
  test results, and known limitations.
- `docs/settings/*` — central settings overview, organization/branding, localization/translations,
  numbering/reference data, user preferences, confidentiality/permissions, history/import-export,
  migration/integrity, test results, and known limitations.
- `docs/maintenance/operations.md` — maintenance operations runbook.
- `docs/roadmap/implementation-phases.md` — phased plan.
