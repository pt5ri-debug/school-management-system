# Data Model Decisions

## 1. Database choice

**Decision:** SQLite is the Phase 0 database, accessed through Prisma 7 and
`@prisma/adapter-better-sqlite3` / `better-sqlite3`. It remains the recommended database for the
10–20-user single-laptop LAN profile, subject to authenticated application-level load testing before
school deployment.

**Why:**

- The approved deployment is one Windows laptop with local storage.
- SQLite removes the PostgreSQL service requirement and the Docker/Compose dependency.
- A single file is simple to back up and restore for a school-owned laptop.
- WAL mode supports concurrent readers and short serialized writes for a small LAN user base.

**Trade-offs:**

- One writer process is assumed. Horizontal multi-writer scaling is not supported.
- SQLite type affinity is more permissive than PostgreSQL. Application validation and tests must
  compensate.
- A single laptop is a single point of failure; backups and a restore procedure are mandatory.
- SQLite does not enforce every domain rule through column types; constraints and application
  checks are deliberate.

## 2. Schema scope

Phase 0 models only foundation configuration and local operations:

| Model                  | Purpose                                                                     |
| ---------------------- | --------------------------------------------------------------------------- |
| `Currency`             | ISO 4217 reference data and minor units.                                    |
| `Organization`         | Tenant root, locale/time zone, base currency, precision, rounding.          |
| `OrganizationCurrency` | Per-organization enabled currencies and precision overrides.                |
| `Branch`               | A branch owned by exactly one organization; unique code per organization.   |
| `BranchStage`          | Join table for a branch's supported school stages.                          |
| `AcademicYear`         | Organization-level academic year.                                           |
| `ExchangeRate`         | Historical exact rate configuration scoped to one organization.             |
| `Attachment`           | Local file metadata scoped to organization and optional branch.             |
| `AuditLog`             | Append-only audit events scoped to organization and optional branch.        |
| `User`                 | Local account, one organization, Argon2id hash, lockout state, branch flag. |
| `Role`                 | Organization-scoped role with English/Arabic names and system flag.         |
| `Permission`           | Global permission catalog keyed by module/action code.                      |
| `UserRole`             | Composite organization/user/role assignment.                                |
| `RolePermission`       | Role-to-permission link.                                                    |
| `UserBranchAccess`     | Explicit organization/user/branch access.                                   |
| `Session`              | Server-side session with hashed token/CSRF values and expiry.               |
| `LoginAttempt`         | Append-only authentication attempt log.                                     |
| `PasswordResetToken`   | One-time local reset token stored as a hash.                                |

Tasks 009–012 add academic structure, admission/enrollment, student-affairs, and daily attendance
tables. Task 013 adds organization/currency settings permissions plus subject, grading-scale,
exam, mark, and append-only history tables. Finance, accounting, payroll, report-card snapshots,
transcripts, and portal tables remain absent. Do not add them without an approved phase. Task 006
added the foundation-level `ExchangeRate` configuration table; Task 007 adds identity, RBAC, session,
login-attempt, and password-reset tables.

## 3. Organization and branch scoping

- `Organization` is the tenant root. Every tenant-owned row must be traceable to one organization.
- `Branch.organizationId` is required. A branch cannot exist without an organization.
- Branch-scoped rows carry `branch_id` in addition to `organization_id` when the row can belong to
  a branch. `Attachment` and `AuditLog` use nullable `branch_id` to represent organization-level
  records.
- Composite uniqueness is deliberate:
  - `Branch @@unique([organizationId, code])`
  - `AcademicYear @@unique([organizationId, name])`
  - `Branch @@unique([organizationId, id])` and `AcademicYear @@unique([organizationId, id])` make
    scoped lookups explicit and prevent a global-id assumption.
- Foreign keys use `RESTRICT` where deleting a parent must not silently remove financial/audit
  evidence or currency references. `CASCADE` is used only for owned child rows where deletion is
  intentional.
- Services must always include the organization scope. Branch writes must verify the branch belongs
  to the organization. Cross-scope reads return no data/404 rather than leaking existence.

Cross-branch authorization is implemented in Task 007. `UserRole` and `UserBranchAccess` use
composite organization foreign keys. A user with `allBranches=false` can access only branches in
`UserBranchAccess`; a user with `allBranches=true` can access any branch in their own organization.
The application still verifies that the branch belongs to the user's organization before granting
access.

## 4. Currency and money

### 4.1 Configuration tables

- `Currency.code` is the ISO 4217 alphabetic code (three uppercase letters). The table is reference
  data; organizations select from it.
- `Organization.baseCurrencyCode` references `Currency` with `RESTRICT`.
- `Organization.currencyPrecision` is 0–4; `Organization.roundingMode` is one of `half_up`,
  `half_even`, `down`, `up`. Both are enforced by CHECK constraints in the initial migration.
- `OrganizationCurrency` stores enabled currencies and an optional precision override; the override
  is constrained to 0–4 when present.

### 4.2 No floating point

Phase 0 does not store monetary amounts. When monetary fields are added:

- Do **not** use JavaScript floating point for storage or arithmetic.
- Prefer integer minor units (for example, store 1234 for 12.34 with precision 2), or exact decimal
  strings with an application decimal library.
- Prisma `Decimal` maps to SQLite `DECIMAL` affinity, which does not enforce exact fixed-point
  arithmetic by itself. Do not assume the database will round or reject an imprecise value.
- Add tests for rounding, precision overflow, negative values, and currency-specific minor units.

### 4.3 Exchange-rate configuration

Task 006 adds `ExchangeRate` as historical configuration:

- `organizationId` scope;
- base and quote ISO currency codes;
- exact positive decimal `rate` stored as text;
- `effectiveFrom` / optional `effectiveTo`;
- optional `source`;
- unique `(organizationId, baseCurrencyCode, quoteCurrencyCode, effectiveFrom)`.

The database does not select a rate for a transaction. It also does not prevent overlapping
effective intervals; the future finance module must define and test the selection policy. The rate
means `1 base = rate quote`.

### 4.4 Exchange-rate snapshots

Future financial transactions must persist an immutable snapshot at transaction time:

- source currency code;
- target/base currency code;
- rate as an exact decimal;
- rate timestamp;
- rate source/reference;
- rounding policy and precision used.

Do not recompute historical amounts from a mutable current-rate table. A rate table may exist for
convenience, but the transaction row must remain self-contained for audit and reporting.

## 5. Academic year

- `AcademicYear` is organization-level in Phase 0.
- Name is unique per organization.
- Start and end dates are stored as DateTime; no school-specific calendar rules are encoded.
- Branch-specific calendars and term/semester structures are deferred until requirements are
  approved.

## 6. Branch stages

- `BranchStage` exists because SQLite has no scalar arrays and because a branch can serve multiple
  stages.
- Supported stage values are defined by `@sms/shared` (`kindergarten`, `primary`, `preparatory`,
  `secondary`) and enforced by a SQLite CHECK constraint. Future branch write routes must still
  validate against the shared constants. Phase 0 exposes no branch write route.
- Adding a stage requires a shared constant change and a migration/validation update.

## 7. Attachments

- Files are stored under `UPLOAD_DIR`, outside `public/`.
- Metadata stores original name, generated stored name, MIME type, byte size, SHA-256, and relative
  storage path.
- `stored_name` and `storage_path` are unique.
- MIME allowlist: plain text, CSV, PDF, PNG, JPEG, DOCX, XLSX. The limit is configurable through
  `MAX_UPLOAD_BYTES` (default 10 MiB).
- The original filename is reduced to its basename and truncated. It is never used as a path.
- Uploads and metadata are committed in one Prisma transaction; the file is deleted if the
  transaction fails.
- Attachment reads require organization scope and, for branch-scoped records, the matching branch.
- No virus scanning is implemented in Phase 0. Treat uploads as untrusted and add scanning before
  accepting files from untrusted users in a future phase.

## 8. Audit log

- `AuditLog` is append-only; no update/delete route is exposed, and SQLite triggers reject direct
  updates/deletes.
- Task 007 records authentication, logout, password change/reset, user/role/branch changes, session
  revocation, bootstrap, and attachment creation with organization, optional branch, action,
  entity type, entity ID, and safe details.
- `actor_type` is `user` for authenticated actions and `system` for bootstrap. `actor_id` is the
  authenticated user ID where available.
- `LoginAttempt` records every login attempt, including unknown accounts; it is also append-only.
- Do not put passwords, password hashes, session tokens, CSRF tokens, reset tokens, credentials, file
  contents, or sensitive personal data in `details`.

## 9. Dates, times, and locale

- Dates use Prisma `DateTime`; SQLite stores them as ISO-like text/numeric values.
- Organization has a time zone and default locale; branch may override the time zone.
- Phase 0 does not implement school calendar rules, daylight-saving policy, or term boundaries.
- Arabic/English UI copy is separate from stored names; organization and branch names have English
  and Arabic columns.

## 10. Identifiers

- Primary keys use UUID strings generated by Prisma (`@default(uuid())`).
- IDs are not sequential and must not be treated as authorization tokens.
- Organization and branch IDs supplied by clients must be validated as UUIDs and scope-checked.

## 11. Migrations

- Prisma Migrate owns schema changes. The committed migration is the source of truth.
- Use `npm run prisma:migrate` in development to create a migration.
- Use `npm run prisma:migrate:deploy` on a deployed laptop.
- `npm run db:setup` generates the client and applies migrations.
- Never edit a deployed database by hand without a documented recovery plan.
- Back up before applying migrations on a school laptop.
- Task 006 migration: `20261206165925_task_006_database_finalization`. It adds `exchange_rates`,
  academic-year date and active-year constraints, composite branch-ownership foreign keys, and
  append-only audit triggers. It rebuilds tables by copying rows; the migration-preservation test
  passes.
- Full procedure: [migration-strategy.md](migration-strategy.md).

## 12. SQLite operational settings

`lib/db.ts` sets:

- `journal_mode = WAL` for concurrent readers and durable writes;
- `busy_timeout = 5000` so a writer waits briefly instead of failing immediately;
- `foreign_keys = ON` so relational integrity is enforced.

The backup script opens a separate connection, uses the SQLite online backup API, checkpoints WAL
into a standalone database file, and verifies `integrity_check` and foreign-key enforcement on the
copy.

### 12.1 Concurrent write rules

The synthetic workload evidence is in `docs/testing/concurrency-load-tests.md`. The rules that must
carry into later phases are:

- Keep write transactions short. Do not hold a transaction open while calling a network service,
  writing a large file, or rendering a report.
- Use `BEGIN IMMEDIATE` for read-then-write transactions so SQLite acquires the write lock before
  the transaction reads data that it intends to update.
- Retry `SQLITE_BUSY` / `SQLITE_LOCKED` with bounded exponential backoff. The production helper is
  `apps/web/lib/sqlite-retry.ts`; it is used for attachment database work and readiness checks.
- Do not retry blindly after an unknown error. Only known busy/locked errors are retried; all other
  errors must surface as a clear failure.
- Never silently swallow a failed write. Return a safe error and leave the database recoverable.

### 12.2 Financial idempotency and optimistic updates

The load-test schema is representative, not a production schema. Future production modules must
adopt these patterns:

- Invoice and payment writes get a client/server-generated idempotency key unique per organization.
  A retried request must not create a second financial row.
- Payment references its invoice through an organization-scoped foreign key. A payment must not
  reference an invoice from another organization.
- Student/attendance updates use a version column or an equivalent compare-and-swap condition.
  A failed compare-and-swap is retried or returned as a conflict, never overwritten silently.
- Attendance uses a unique key such as organization, branch, student, date, and period so repeated
  registration is an upsert, not a duplicate.
- Monetary amounts remain integer minor units or exact decimal strings; no `FLOAT`/`REAL` money.
- Every financial write and correction is audited. The actor identity must come from authentication,
  not a client-supplied field.

These are design requirements for Phase 2–5; they are not implemented in the Phase 0 Prisma schema.

## 12.1 Task 008 user-management model

- `User.category` is a closed application-level category, not an authorization role. Roles and
  permissions remain the authorization source. Category drives profile compatibility and UI
  defaults only.
- `User.username` and `User.employeeNumber` are optional. Username is globally unique for local
  sign-in; employee number is unique per organization. Both are nullable because existing accounts
  and non-staff users may not have them.
- `User.defaultBranchId` is an organization-scoped branch reference. It is a convenience default,
  not a grant. Effective access remains `UserBranchAccess` or `allBranches`; services reject a
  default branch outside the actor's authority.
- `PersonProfile` holds only identity-linking metadata: type, reference code, English/Arabic name,
  optional branch, and active flag. It deliberately excludes academic, attendance, financial,
  health, and special-category data.
- A profile is unique per organization/profile type/reference code and can be linked to at most one
  user. Profile type must be compatible with the account category. Example: a `TEACHER` account can
  link a `TEACHER` profile but not a `STUDENT` profile.
- `GuardianStudentLink` is a minimal many-to-many guardian/student profile association for future
  portal authorization. It is not an enrollment, custody, billing, or legal relationship record.
- Branch visibility is computed from the authenticated actor. Actors without `allBranches` only see
  accounts that have branch access or a default branch in their own branch set. A branch manager
  cannot enumerate or mutate another branch's accounts.
- Role copy duplicates a role's permission bundle under a new code. System roles remain immutable;
  custom roles can be deactivated only when no active user assignment would be stranded.

No student, attendance, examination, finance, or accounting table is added by Task 008.

## 12.2 Task 009 academic structure model

- `EducationalStage` is configurable organization data, not a hardcoded enum. The default starter
  catalog (Kindergarten, Primary, Preparatory, Secondary) is seeded for existing organizations and
  created during first bootstrap, but administrators can edit it.
- `Grade` belongs to one `EducationalStage` and is organization-wide. It is not duplicated per
  branch; a branch offers stages through `BranchStage`.
- `AcademicYear` is organization-wide. A partial unique index permits at most one active year per
  organization. `AcademicTerm` belongs to one year, must stay inside the year dates, and terms in the
  same year must not overlap. The service and database triggers enforce these rules. These are
  configuration validations, not promotion rules.
- `Classroom` belongs to one branch. `Section` belongs to one branch, one academic year, and one
  grade, with an optional classroom. The service requires the grade's stage to be offered by the
  branch. Section capacity must be positive; reducing capacity below `enrolled_count` is rejected.
- `AcademicCalendarEvent` may be organization-wide (`branch_id = NULL`) or branch-specific. Event
  dates are inclusive; the database only enforces `ends_on >= starts_on` because a one-day event is
  valid.
- `SchoolCalendar` and `SchoolCalendarDay` store a branch working week. Weekday numbers are 0–6 and
  at least one working day is required. This is not a timetable, holiday policy, or attendance rule.
- All academic configuration rows use organization and branch composite foreign keys where
  applicable. No academic table stores money. Future finance tables must use exact decimal/integer
  representations and immutable exchange-rate snapshots; no such workflow is implemented here.
- No student, guardian, enrollment, attendance, examination, or financial table is added by Task 009.

## 12.3 Task 010 admission and enrollment model

- `AdmissionApplication` is a snapshot of a prospective student. It is deliberately separate from
  `Student`; approval creates the student record. The application stores the requested branch, year,
  stage, and grade plus guardian contact data captured at intake.
- Application numbers, student numbers, and guardian numbers come from `NumberSequence`, read and
  incremented inside the same transaction. The prefix is organization configuration, not a
  hardcoded school rule.
- `AdmissionApplicationDocument` stores metadata and a version per category. The attachment file
  lives under `UPLOAD_DIR`; replacing a document creates a new version and marks the previous
  version non-current. File, version, category, application, and organization identity fields are
  immutable through a database trigger.
- Approval is one transaction: create or reuse the student, create or reuse the guardian, link the
  guardian, optionally create the first enrollment, update the application, and write the decision
  and audit event. If section capacity is full, the entire transaction rolls back, including the
  student and number increment.
- After approval, the application is not withdrawn directly. The enrollment is withdrawn or
  transferred, and the student status is changed through the student status workflow. This avoids an
  approved application silently leaving an active student with no enrollment.
- `StudentEnrollment` is the enrollment history. At most one `ACTIVE` enrollment exists per student,
  enforced by a partial unique index. Section `enrolled_count` is incremented and decremented inside
  the same transaction as enrollment, transfer, withdrawal, or re-admission.
- Transfer records preserve the previous section/grade/branch, the target section/grade/branch, the
  effective date, and the actor. Withdrawal does not delete history.
- Guardian contact flags (`is_primary`, `is_emergency`, `is_authorized_pickup`,
  `can_receive_communications`) belong to `GuardianStudentLink`, not to the person profile. Only one
  primary guardian is allowed per student.
- Duplicate detection compares normalized names and date of birth. It is a warning, not an
  automatic rejection; an authorized actor must acknowledge it. No school-specific identity or
  legal matching rule is invented.
- Document requirements are organization configuration. If `require_documents_for_approval` is true,
  every active required category must have a current `ACCEPTED` document before approval.
- Student health data, medical notes, custody orders, and other special-category data are not part
  of this model. Adding them requires a privacy and retention design.
- Money is not stored in this module. Future finance tables must use exact decimal/integer
  representation and immutable exchange-rate snapshots.

## 12.4 Task 011 student affairs model

Student affairs extends the existing student and enrollment records. It does not create a second
student master record. Every workflow table carries `organization_id`; branch-scoped tables also
carry `branch_id` and use composite foreign keys to the organization-scoped branch, student, and
enrollment records.

- Requests, transfers, withdrawals, re-admissions, official documents, and administrative notes are
  permanent records. SQLite triggers reject deletes, and status/event history tables are append-only.
- Official document rows store an immutable JSON snapshot of the verified source data. The PDF is
  regenerated from that snapshot, so later student edits do not silently change an issued document.
- Clearance is a manual checklist. The schema records `source` values such as `FINANCE` or `LIBRARY`
  but does not read balances from modules that do not exist.
- A cancelled or rejected withdrawal or re-admission is retained. A new attempt may be created for
  the same enrollment or completed withdrawal, while the service layer rejects a second open attempt.
  Database uniqueness is therefore not imposed on `(enrollment_id)` or `(withdrawal_id)` alone.
- Confidential administrative notes are filtered in the service layer. Reports never include note
  content, and restricted notes require `student-affairs.confidential.view`.

## 12.5 Task 012 attendance model

Attendance is daily-only in Task 012. The schema keeps a `mode` column so an approved future
timetable design can add period rows without rewriting daily history, but the service layer and UI
accept only `DAILY`.

- `AttendanceRegister` is unique by organization, section, attendance date, and mode. It is the
  finalization unit and stores expected/recorded counters, lifecycle actors and timestamps, and an
  exception reason for authorized non-working days.
- `AttendanceRecord` is unique by organization, register, and student, with a second unique key on
  organization, student, date, and mode. A row is created for every expected student, including
  `NOT_RECORDED`.
- Records use an integer `version` for compare-and-swap updates. Finalized registers are protected
  by SQLite triggers, and records cannot be deleted.
- `AttendanceRecordHistory` and `AttendanceRegisterStatusHistory` are append-only. Correction
  reasons are required when reopening and when changing records in a reopened register.
- `AttendanceExcuse` keeps the original record status. Approval records the excuse separately; a
  partial unique index prevents more than one active excuse for the same record.
- Attendance settings are branch configuration. The migration seeds defaults for existing branches
  and grants attendance permissions to the system administrator and a narrower staff set.
- Notifications are internal `AttendanceNotification` rows with deduplication keys. No external
  delivery provider is configured.
- No health data is stored. Excuse reasons are short administrative explanations, not medical
  records. Period attendance, legal absence rules, and jurisdiction-specific thresholds remain
  deferred decisions.

## 12.6 Task 013 Phase 1b settings and examination model

### 12.6.1 Organization and currency settings

Phase 1b adds no table. It adds `organization.manage` and `organization.currency.manage`
permissions and writes through the existing `organizations` and `organization_currencies` tables.
The service validates the default locale, time zone, ISO 4217 codes, precision 0–4, and the fixed
rounding modes. The base currency must be enabled and cannot be removed from the organization's
enabled list. Organization-wide writes require `allBranches`; a branch-scoped user cannot change
organization or currency settings.

### 12.6.2 Subjects and grading

`Subject` and `GradingScale` are organization-wide because the same subject catalog and scale can be
used by multiple branches. Both are soft-deactivated, not deleted. `GradingScaleBand` stores a
percentage range in basis points (0–10000), a bilingual label, and display order. The service rejects
overlaps; the migration adds a CHECK for range validity and `min <= max`.

Bands are a school decision. The implementation does not infer pass/fail, promotion, retention, or
rank from a band. An exam subject can carry an optional configured pass mark for display and
comparison only.

### 12.6.3 Exams and marks

An `Exam` is branch-scoped through its section. It stores the organization, branch, academic year,
section, optional term, optional grading scale, code, bilingual names, assessment type, exam date,
status, version, and actor/timestamp fields. Code is unique per organization, section, and academic
year. The service verifies that the term belongs to the exam academic year and the grading scale
belongs to the organization.

Marks use integer hundredths (`score_centi`, `max_mark_centi`, `pass_mark_centi`). This avoids
floating-point storage and matches the precision strategy planned for future money fields without
pretending that marks are currency. `ExamMark` stores one row per exam subject and student, with
absence, optional remarks, optimistic version, and actor fields. `ExamSubject.max_mark_centi` must be
positive; a pass mark cannot exceed it. The database adds CHECK constraints for these rules and for
absence/score consistency.

Status lifecycle is `DRAFT → PUBLISHED → CLOSED`. Publishing and closing require
`exam.publish`; reopening requires `exam.correction` and a reason. Every transition appends to
`ExamStatusHistory`. Marks can be written only while the exam is `DRAFT`; updates use the client's
expected version, and every entry or correction appends to `ExamMarkHistory`. SQLite triggers reject
updates/deletes on both history tables and deletes on `exam_marks`.

### 12.6.4 Results

Results are computed from stored marks and the selected grading scale at read time. Totals include
only entered, non-absent subjects; missing subjects are reported separately. Percentages use basis
points. This makes a result reproducible from stored marks and scale bands, but it is not a report
card or transcript. Official report-card layout, promotion rules, and transcript rules remain
deferred decisions.

## 12.7 Task 013 Phase 1c/1d examination lifecycle

The Phase 1c/1d work extends the Phase 1b exam foundation. It adds no finance or accounting table.

### 12.7.1 Periods, categories, and schedules

`ExamPeriod` is branch-scoped and tied to an academic year with an optional term. Code is unique per
organization, branch, year, and code. Status is `DRAFT`, `PUBLISHED`, or `CANCELLED`; cancelling
requires a reason and appends an audit event. `AssessmentCategory` is organization-wide and
soft-deactivated. `Exam` now carries optional `period_id`, `assessment_category_id`, `start_time`,
`duration_minutes`, `room_id`, `term_exception_reason`, `is_cancelled`, and `is_makeup`.

A schedule date outside the exam term is rejected unless the actor has `exam.schedule.exception` and
supplies a reason. Rooms are optional and must belong to the same branch. Start time uses `HH:MM`
and duration is 1–600 minutes.

### 12.7.2 Marks registers

`ExamMarkRegister` is the submission unit for one exam subject. It stores expected and entered
counts, a version, and the submitted/reviewed/approved/returned/locked actor and timestamp fields.
Status is `DRAFT`, `SUBMITTED`, `APPROVED`, `RETURNED`, or `LOCKED`.

Marks can be entered only while the register is `DRAFT` or `RETURNED`. Submission requires every
expected student to have a non-`NOT_ENTERED` mark. Review can return a register with a reason;
approval records the actor and time. A user cannot approve a register they submitted unless they hold
`exam.mark.self_approve`. Locking is available after approval. Reopening an approved or locked
register requires `exam.mark.reopen` and a reason. Each transition writes an audit event.

`ExamMark` now stores `exam_status` (`NOT_ENTERED`, `PRESENT`, `ABSENT`, `EXCUSED`, `MAKEUP_REQUIRED`, `MAKEUP_COMPLETED`) and an
optional `excuse_id`. An `EXCUSED` mark requires an approved attendance excuse for the same student
and date. Absence and score remain mutually exclusive. `ExamSubjectTeacher` is optional; when any
assignment exists for a subject, non-admin mark entry is limited to assigned teachers.

### 12.7.3 Makeups

`ExamMakeup` links an original mark to an optional makeup exam and an optional makeup mark. Status is
`REQUESTED`, `APPROVED`, `SCHEDULED`, `COMPLETED`, or `CANCELLED`. The original mark is never
overwritten. Completion requires a makeup mark on the same subject as the original mark. The
`include_in_result` flag is an explicit operator decision; it defaults to false.

### 12.7.4 Weighted result batches

`ResultBatch` stores the section, academic year, optional term and exam period, optional grading
scale, subject weighting (`EQUAL` or `SCORE`), lifecycle status, version, and actor/timestamp fields.
`ResultBatchStudent` and `ResultBatchSubject` store exact integer-hundredth totals, basis-point
percentages, grade labels, pass/fail comparison, and missing/absent counts. `calculation_json`
preserves the inputs used for the calculation.

Calculation reads only marks whose register is `APPROVED` or `LOCKED`. It rejects an unapproved
register, a missing expected mark, or subject weights that do not total 10000 basis points. Results
are never calculated from `DRAFT`, `SUBMITTED`, or `RETURNED` marks.

Status is `CALCULATED`, `APPROVED`, `PUBLISHED`, `LOCKED`, or `REVOKED`. A new batch may supersede a
published or locked batch with a reason; the superseded batch keeps its snapshots and is marked
`superseded_by_batch_id`. Publication writes immutable snapshots and exposes them to linked
parent/student readers. Revocation requires a reason. Locking prevents further changes. No official
promotion, retention, rank, report-card, or transcript rule is invented.

### 12.7.5 Exchange rates and money

Phase 1c/1d still stores no monetary transaction. The existing organization base currency,
precision, rounding mode, and currency snapshots are unchanged. Future finance tables must store
amounts as integer minor units or exact decimals and must copy the exchange-rate snapshot onto each
transaction; no accounting workflow is added here.

## 13. Deferred decisions

- Exact monetary column representation (integer minor units vs. decimal strings).
- Exchange-rate provider, snapshot schema, and revaluation policy.
- Student/guardian identity matching, custody, and long-term retention beyond Task 010.
- Multi-organization identities, MFA/SSO, and a break-glass recovery CLI.
- Grading, promotion, holiday, and attendance rules by branch/jurisdiction.
- Tax, accounting, and legal rules by jurisdiction.
- Upload virus scanning and retention.
- Backup encryption and off-device retention.
- Any future cloud/multi-site synchronization design.

## 14. Task 006 finalization

- Database decision: SQLite remains selected conditionally. See
  [final-database-decision.md](final-database-decision.md).
- Actual schema: foundation tables, Task 007 identity/security tables, Task 008 user/profile
  tables, Task 009 academic structure tables, and Task 010 admission/student/enrollment tables. See
  [schema-overview.md](schema-overview.md) and [data-dictionary.md](data-dictionary.md).
- Constraints, triggers, and indexes: [constraints-and-indexes.md](constraints-and-indexes.md).
- Multi-currency integrity: [multi-currency-data-integrity.md](multi-currency-data-integrity.md).
- Migration procedure: [migration-strategy.md](migration-strategy.md).
- Backup policy: [backup-policy.md](../operations/backup-policy.md).
- Restore procedure: [database-restore.md](../operations/database-restore.md).
- Test evidence: [database-integrity-test-plan.md](../testing/database-integrity-test-plan.md) and
  [concurrency-test-results.md](../testing/concurrency-test-results.md).
