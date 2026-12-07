# Requirements

## 1. Purpose and scope

This document defines the foundation and delivered phases of a bilingual school management and
student affairs system. Phase 0 establishes a safe local-first foundation. Tasks 007–013 add
authentication, user management, academic structure, admission/enrollment, student affairs, daily
attendance, organization/currency settings, the examination/mark foundation, finance workflows,
and library management. Accounting, tax, HR, payroll, official promotion/report-card rules, and
general portal workflows remain out of scope.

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
| F-024 | Cross-branch roles                 | Implemented in Task 007 through organization-scoped roles and explicit `UserBranchAccess`/`allBranches`.            |

### 3.3A Authentication, sessions, and authorization (Task 007)

| ID    | Requirement                   | Acceptance                                                                                                                                                 |
| ----- | ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-070 | Local authentication          | Argon2id password hashes; no default account/password; generic login failures; unknown-account timing equalization.                                        |
| F-071 | Password policy               | Configurable length/classes; weak/common passwords rejected; passwords and reset tokens never logged.                                                      |
| F-072 | Login protection              | Configurable failed-attempt lockout; append-only login attempts; disabled accounts cannot log in.                                                          |
| F-073 | Server-side sessions          | Random token stored only as SHA-256 hash; HttpOnly/SameSite cookies; idle and absolute expiry; rotation on login.                                          |
| F-074 | Revocation                    | Logout, password change/reset, account deactivation, and administrator action revoke sessions.                                                             |
| F-075 | CSRF and origin               | Unsafe cookie-authenticated requests require a matching double-submit token; supplied Origin must match `APP_ORIGIN`/request origin.                       |
| F-076 | RBAC                          | Permission codes, organization-scoped roles, multiple roles per user, deny-by-default route checks, no hardcoded role-name authorization.                  |
| F-077 | Organization isolation        | Authenticated organization comes from the session; cross-organization reads/writes return 404; composite organization foreign keys.                        |
| F-078 | Branch isolation              | `UserBranchAccess`/`allBranches` checked server-side; cross-branch upload/download denied; branch must belong to the user's organization.                  |
| F-079 | Privilege escalation controls | Actors cannot grant permissions they lack, assign roles with permissions they lack, grant all-branch access they lack, or change their own roles/branches. |
| F-080 | Security administration       | Authorized administrators can manage users, roles, branch access, sessions, reset tokens, and view security audit events.                                  |
| F-081 | First administrator setup     | One-time `BOOTSTRAP_TOKEN`; setup disabled after the first user; no default credentials.                                                                   |
| F-082 | Security audit                | Auth/admin events in append-only `AuditLog`; all login attempts in append-only `LoginAttempt`; no secrets in either.                                       |
| F-083 | Protected attachments         | Existing attachment upload/download require authentication, permission, CSRF for upload, and branch authorization.                                         |
| F-084 | LAN authentication            | Protected routes require authentication; HTTP LAN is documented as unencrypted; HTTPS is a deployment decision.                                            |

### 3.3B User management and system administration (Task 008)

| ID    | Requirement                    | Acceptance                                                                                                                                                                           |
| ----- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| F-090 | Account categories             | Accounts have one of SYSTEM_ADMIN, ORG_ADMIN, BRANCH_MANAGER, PRINCIPAL, ADMIN_STAFF, TEACHER, ACCOUNTANT, STUDENT_AFFAIRS, LIBRARIAN, STUDENT, GUARDIAN, or AUDITOR.                |
| F-091 | Account identity fields        | Optional unique username, employee number, English/Arabic names, default branch, and linked person profile.                                                                          |
| F-092 | Profile linking                | A `PersonProfile` can be linked to at most one account; profile type must match the account category; guardian links require guardian and student profile types in one organization. |
| F-093 | Branch-scoped administration   | Actors without `allBranches` list, read, update, lock, reset, revoke sessions for, and link profiles only for accounts in their assigned branches. Cross-branch access returns 404.  |
| F-094 | Organization administration    | Actors with `allBranches` can administer the whole organization, subject to permission and anti-escalation checks.                                                                   |
| F-095 | Anti-escalation                | Actors cannot assign roles/permissions or all-branch access beyond their own permissions and branch authority; self role/branch/lock changes are rejected.                           |
| F-096 | Account lifecycle              | Activate/deactivate, lock/unlock, revoke sessions, and issue one-time password-reset tokens. Deactivation and locking revoke active sessions.                                        |
| F-097 | Temporary password enforcement | Accounts created or reset by an administrator can be required to change the password before using protected admin routes.                                                            |
| F-098 | Role administration            | Authorized administrators can create/update roles, copy roles where safe, and activate/deactivate custom roles. System roles remain protected.                                       |
| F-099 | Admin surfaces                 | Bilingual admin pages for dashboard, users, roles, permissions, branch access, sessions, audit log, and profiles; API routes enforce the same server-side rules.                     |
| F-100 | Sensitive-data boundary        | Phase 0 profiles contain identity-linking metadata only. No health, academic, attendance, financial, or special-category data is stored.                                             |

### 3.3C Academic structure (Task 009)

| ID    | Requirement                 | Acceptance                                                                                                                                   |
| ----- | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| F-110 | Configurable stages         | Administrators can create/update stages and grades with English/Arabic names; the starter four-stage catalog is seeded but editable.         |
| F-111 | Branch stage offering       | A branch offers one or more stages through `BranchStage`; a section's grade stage must be offered by that branch.                            |
| F-112 | Academic years and terms    | One active year per organization; terms stay within the year and do not overlap.                                                             |
| F-113 | Branch class structure      | Classrooms and sections are branch-scoped; sections reference one year and one grade, with optional classroom and capacity.                  |
| F-114 | Capacity protection         | Section capacity is positive and cannot be reduced below `enrolled_count`.                                                                   |
| F-115 | Academic calendar           | Organization-wide or branch-specific events with inclusive dates; branch-scoped users see only their branches plus organization-wide events. |
| F-116 | Branch working days         | Each branch has a configured working week with at least one working day; no timetable is generated.                                          |
| F-117 | Isolation and authorization | Every academic read/write is organization-scoped and branch-authorized; cross-organization IDs return 404, unauthorized branches 403.        |
| F-118 | Audit                       | Academic configuration changes write append-only audit events with the authenticated actor.                                                  |
| F-119 | No business modules         | Task 009 stores structure only; no student enrollment, attendance, examination, grading, or financial workflow is implemented.               |

### 3.3D Student admission and enrollment (Task 010)

| ID    | Requirement                 | Acceptance                                                                                                                                                                                                                                                                                                                  |
| ----- | --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-120 | Admission workflow          | Draft, submit, review, document request, waitlist, approve, reject, and withdraw transitions are explicit; rejection requires a reason.                                                                                                                                                                                     |
| F-121 | Atomic approval             | Approval creates or reuses the student and guardian, links the guardian, optionally enrolls, writes decision/audit history, and rolls back fully on failure.                                                                                                                                                                |
| F-122 | Student and guardian data   | Student profiles are branch-scoped; guardians are organization- or branch-scoped and linked with primary/emergency/pickup/communication flags.                                                                                                                                                                              |
| F-123 | Documents                   | Configurable categories, versioned uploads, current-version tracking, accept/reject/replacement review, and required-document enforcement.                                                                                                                                                                                  |
| F-124 | Duplicate warning           | Normalized name and date-of-birth matches produce a warning that an authorized actor must acknowledge; no automatic legal match is invented.                                                                                                                                                                                |
| F-125 | Enrollment lifecycle        | Enroll, transfer, withdraw, and re-admit with history. At most one active enrollment per student and section capacity enforced atomically.                                                                                                                                                                                  |
| F-126 | Numbering                   | Application, student, guardian, and enrollment numbers come from organization-scoped atomic sequences with configurable prefixes.                                                                                                                                                                                           |
| F-127 | Isolation and authorization | Admission, student, guardian, document, and enrollment reads/writes are organization-scoped and branch-authorized; cross-organization IDs return 404.                                                                                                                                                                       |
| F-128 | Audit                       | Workflow, status, guardian-link, document-review, and enrollment changes write audit/history records with the authenticated actor.                                                                                                                                                                                          |
| F-129 | No later modules            | Task 010 does not implement attendance, examinations, grading, finance, accounting, portals, or health data.                                                                                                                                                                                                                |
| F-130 | Direct registration         | An authorized administrator can create a student, guardian, guardian link, and active enrollment in one transaction without first creating an admission application. Only `NEW` and `TRANSFER` enrollment types are accepted; reviewed admissions remain the path for `RETURNING`, `GRADE_PROGRESSION`, and `RE_ADMISSION`. |
| F-131 | Guardian student linking    | A guardian can be linked to or unlinked from a student from the guardian detail page, with primary, emergency, pickup, and communication flags. Both records must be visible in the actor's branch scope.                                                                                                                   |

### 3.3E Attendance management (Task 012)

| ID    | Requirement         | Acceptance                                                                                                                                                |
| ----- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-140 | Daily register      | One register per organization, section, date, and mode; expected students come from active enrollments on that date.                                      |
| F-141 | Statuses            | Present, absent, late, excused absence, and early departure are recorded; unrecorded rows remain visible until completed.                                 |
| F-142 | Finalization        | A complete register can be submitted and finalized; finalized records are read-only until an authorized reopening with a reason.                          |
| F-143 | Corrections         | Record changes use optimistic version checks and append-only history; deletes are rejected.                                                               |
| F-144 | Working days        | Non-working days require an exception reason and the `attendance.exception.record` permission.                                                            |
| F-145 | Excuses             | Excuses have submit, review, approve, reject, and return-for-correction transitions; approval does not erase the original absence.                        |
| F-146 | Reports             | Working-day based branch, grade, section, student, monthly, term, and year reports with CSV export. Period attendance is unavailable.                     |
| F-147 | Notifications       | Internal in-app notifications only; deduplication prevents repeated events. No external messaging provider is configured.                                 |
| F-148 | Linked visibility   | Guardians and students see linked students only and cannot change attendance.                                                                             |
| F-149 | Isolation and audit | Every attendance read/write is organization- and branch-scoped; cross-branch identifiers return 404; lifecycle and correction history identify the actor. |

### 3.3F Examinations and grading (Task 013)

| ID    | Requirement                 | Acceptance                                                                                                                                                                                                                   |
| ----- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-150 | Subjects and scales         | Subjects and grading scales are organization-wide, bilingual, unique per organization, and can be deactivated without deleting history.                                                                                      |
| F-151 | Grading bands               | Bands are percentage ranges in basis points 0–10000 with English/Arabic labels; overlaps are rejected and the database checks the range.                                                                                     |
| F-152 | Exam scope                  | An exam belongs to one organization, branch, academic year, and section, with an optional term and grading scale; code is unique per section and academic year.                                                              |
| F-153 | Lifecycle                   | Draft → published → closed transitions are explicit; reopening requires `exam.correction` and a reason, and every transition is recorded in append-only status history.                                                      |
| F-154 | Exact marks                 | Marks are integer hundredths, never floating point; maximum mark is positive and an optional pass mark cannot exceed it.                                                                                                     |
| F-155 | Mark corrections            | Mark writes require a draft or returned marks register, use optimistic version checks, reject deletes, and append mark history with actor, before/after values, and reason where supplied.                                   |
| F-156 | Results                     | Results show per-subject scores, absent/missing indicators, exact totals, percentage in basis points, and grade labels from the configured scale. CSV export is available.                                                   |
| F-157 | No invented rules           | No official pass/fail, promotion, retention, rank, report-card, or transcript rule is implemented. A configured pass mark is a comparison only.                                                                              |
| F-158 | Isolation and authorization | Exam reads/writes are organization- and branch-scoped; organization-wide subject/scale settings require all-branch access; cross-branch exam access is rejected.                                                             |
| F-159 | Periods and schedules       | Branch-scoped exam periods have draft/published/cancelled states and a cancellation reason. Schedules store date, start time, duration, optional room, and require `exam.schedule.exception` plus a reason outside the term. |
| F-160 | Marks registers             | Each exam subject has a register with expected/entered counts and draft, submitted, approved, returned, and locked states. Submission requires every expected mark.                                                          |
| F-161 | Separation of duties        | A submitter cannot approve their own register without `exam.mark.self_approve`. Reopening an approved or locked register requires `exam.mark.reopen` and a reason.                                                           |
| F-162 | Makeups                     | A makeup links an original mark to a makeup exam/mark without overwriting the original. The makeup mark must use the same subject; inclusion in results is explicit.                                                         |
| F-163 | Weighted result batches     | Result batches support equal or score weighting, reject weights that do not total 10000 basis points, and read only approved or locked registers.                                                                            |
| F-164 | Result publication          | Batches move through calculated, approved, published, locked, revoked, and superseded states. Publication stores immutable student/subject snapshots.                                                                        |
| F-165 | Examination reports         | Schedule, missing-mark, absence/makeup, subject-statistics, pass/fail, and student-result reports are available with CSV export.                                                                                             |
| F-166 | Parent/student results      | Linked parents/students can read published result batches only; no general portal or result mutation is provided.                                                                                                            |

### 3.3G Library management (Task 015)

| ID    | Requirement         | Acceptance                                                                                                                                                                               |
| ----- | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-170 | Library settings    | Each branch library stores bilingual names, opening hours, borrowing limit, loan/renewal days, reservation policy, eligibility blocks, and charge policy. Policies are configuration.    |
| F-171 | Catalog             | Organization-wide titles, authors, publishers, categories, and keywords are bilingual; physical copies are branch-owned with barcode, accession number, condition, and status history.   |
| F-172 | Borrowers           | Students and staff can be registered as borrowers; eligibility checks enforce active status, branch access, optional enrollment, overdue, lost, and open-incident blocks.                |
| F-173 | Circulation         | Checkout, return, and renewal change copy status transactionally; one active loan per copy and one active reservation per borrower/title/library are enforced by partial unique indexes. |
| F-174 | Reservations        | Reservations move through waiting, ready, fulfilled, cancelled, and expired states with queue order and hold policy.                                                                     |
| F-175 | Incidents           | Lost, damaged, overdue, and other incidents support investigation, resolution, waiver, copy withdrawal/restoration, and optional charge generation.                                      |
| F-176 | Money and finance   | Library amounts use integer minor units and ISO 4217 codes. Approved charges create one idempotent finance invoice through the finance service, preserving the exchange-rate snapshot.   |
| F-177 | Reports             | Catalog, availability, borrowed, overdue, reservation, lost, damaged, inventory, history, most-borrowed, unused, activity, and charge-summary reports support CSV export.                |
| F-178 | Linked visibility   | Guardians/students see only linked students' loans, reservations, history, charges, and incidents; the view is read-only.                                                                |
| F-179 | Isolation and audit | Every library read/write is organization- and branch-scoped; cross-branch identifiers are rejected; circulation, incidents, and charges write append-only history/audit records.         |
| F-180 | No invented policy  | No legal lending age, fine, tax, replacement, depreciation, or accounting rule is hard-coded. The module does not implement offline operation or synchronization.                        |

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

| ID    | Requirement               | Acceptance                                                                                                                            |
| ----- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| F-040 | Academic year             | Organization-level year with name, start/end dates, active flag, per-organization unique name; one active year.                       |
| F-041 | Branch stages             | A branch offers stages through `BranchStage`; the academic module validates stage offerings before section writes.                    |
| F-042 | Branch-specific calendars | Implemented as branch working days and organization-wide/branch-specific calendar events; no timetable or holiday policy is inferred. |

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
- Authentication, session, CSRF, RBAC, and organization/branch isolation controls are implemented.
  LAN access must still use a trusted private network; plain HTTP is not transport-encrypted.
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

- Staff/HR, attendance, examination, results, fees, payments, accounting, payroll, library,
  transport, or portal modules. Task 010 adds the administrative admission/student/guardian/
  enrollment workflow as an approved exception.
- Multi-organization identities, MFA/SSO, email/SMS recovery, a break-glass CLI, or TLS termination.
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
5. `/api/v1/status` reports `local-lan` and `phase-0-local-first-auth`, including authentication
   and RBAC capabilities.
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
13. **LAN gate:** authentication and authorization are implemented and security tests pass. LAN use
    still requires a trusted private network; plain HTTP is not encrypted. HTTPS remains a
    deployment decision.
14. Task 008 user management passes its integration tests, including branch-scoped administration,
    profile ownership/type checks, self-escalation rejection, deactivation/lock session revocation,
    temporary-password enforcement, role copy/status, and dashboard/audit scoping.
15. Task 009 academic structure passes its integration tests, including stage/grade configuration,
    one-active-year and term-overlap rules, capacity protection, branch-stage consistency, calendar
    settings, and branch-scoped read/write isolation.
16. Task 010 admission/enrollment passes its integration tests, including the full lifecycle,
    required-document enforcement, duplicate acknowledgement, atomic capacity rollback, concurrent
    last-seat approval, and cross-branch isolation.
17. Task 013 settings and examinations pass their integration tests, including organization and
    currency settings, all-branch enforcement, grading-band overlap rejection, exam periods,
    schedules and term exceptions, marks registers, self-approval separation, makeups, weighted
    result batches, publication snapshots, exact marks, correction history, grade computation,
    stale-version rejection, parent/student visibility, and cross-branch isolation.

## 7. Open decisions

The following require explicit decisions before later phases:

- Multi-organization identity model.
- MFA/SSO and email-based recovery.
- TLS termination and certificate management.
- Break-glass recovery procedure for the last administrator.
- Student/guardian identity and privacy retention.
- Timetable, holiday, attendance, official grading, pass/fail, promotion, retention, rank,
  report-card, transcript, and legal rules by jurisdiction.
- Currency precision/rounding by transaction type.
- Exchange-rate source and snapshot fields.
- Backup encryption and off-device retention.
- Future cloud or multi-site synchronization design, if any.
