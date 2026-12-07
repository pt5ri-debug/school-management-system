# Constraints and Indexes

## 1. Enforcement model

SQLite does not enforce all rules through column types. The project uses four layers:

1. Prisma schema and application validation for input shape;
2. SQL foreign keys and unique indexes;
3. SQL CHECK constraints, partial unique indexes, and triggers in migrations;
4. transaction boundaries and application-level organization/branch scope checks.

The database is a backstop. Application services must still include organization scope and verify
branch ownership before writing.

## 2. Foreign keys

| Child                                      | Parent                           | Delete/update       | Purpose                                                   |
| ------------------------------------------ | -------------------------------- | ------------------- | --------------------------------------------------------- |
| `organizations.base_currency_code`         | `currencies.code`                | RESTRICT / RESTRICT | Base currency must exist and cannot be deleted while used |
| `organization_currencies.organization_id`  | `organizations.id`               | CASCADE / CASCADE   | Owned configuration                                       |
| `organization_currencies.currency_code`    | `currencies.code`                | RESTRICT / RESTRICT | Currency reference                                        |
| `branches.organization_id`                 | `organizations.id`               | CASCADE / CASCADE   | Branch ownership                                          |
| `branch_stages.branch_id`                  | `branches.id`                    | CASCADE / CASCADE   | Owned stages                                              |
| `academic_years.organization_id`           | `organizations.id`               | CASCADE / CASCADE   | Organization-owned year                                   |
| `exchange_rates.organization_id`           | `organizations.id`               | CASCADE / CASCADE   | Organization-owned rates                                  |
| `exchange_rates.base_currency_code`        | `currencies.code`                | RESTRICT / RESTRICT | Base currency reference                                   |
| `exchange_rates.quote_currency_code`       | `currencies.code`                | RESTRICT / RESTRICT | Quote currency reference                                  |
| `attachments.organization_id`              | `organizations.id`               | RESTRICT / CASCADE  | Audit-preserving ownership                                |
| `attachments (organization_id, branch_id)` | `branches (organization_id, id)` | RESTRICT / CASCADE  | Reject cross-organization branch                          |
| `audit_logs.organization_id`               | `organizations.id`               | RESTRICT / CASCADE  | Audit-preserving ownership                                |
| `audit_logs (organization_id, branch_id)`  | `branches (organization_id, id)` | RESTRICT / CASCADE  | Reject cross-organization branch                          |

`PRAGMA foreign_keys = ON` is set in `lib/db.ts`, the backup verifier, the restore verifier, and
the test migration helper. A connection that does not enable it does not get foreign-key enforcement.

## 3. Unique and primary keys

| Object                    | Key                                                                          |
| ------------------------- | ---------------------------------------------------------------------------- |
| `currencies`              | `code`                                                                       |
| `organizations`           | `slug`                                                                       |
| `organization_currencies` | `(organization_id, currency_code)`                                           |
| `branches`                | `(organization_id, code)` and `(organization_id, id)`                        |
| `branch_stages`           | `(branch_id, stage)`                                                         |
| `academic_years`          | `(organization_id, name)` and `(organization_id, id)`                        |
| `academic_years` active   | partial unique `(organization_id)` where `is_active = 1`                     |
| `exchange_rates`          | `(organization_id, base_currency_code, quote_currency_code, effective_from)` |
| `attachments`             | `stored_name`, `storage_path`                                                |
| `audit_logs`              | `id`                                                                         |

## 4. CHECK constraints

The initial migration and Task 006 migration add checks that Prisma cannot express:

- Currency code length 3 and uppercase.
- Currency minor units 0–4.
- Organization locale `ar`/`en`.
- Organization currency precision 0–4.
- Organization rounding mode in the approved list.
- Organization-currency precision override null or 0–4.
- Branch stage in `kindergarten`, `primary`, `preparatory`, `secondary`.
- Attachment size non-negative.
- Academic year `ends_on > starts_on`.
- Exchange rate base and quote differ.
- Exchange rate is a positive plain decimal with no sign, exponent, or multiple decimal points.
- Exchange rate effective-to is null or later than effective-from.

## 5. Indexes

Initial indexes:

- `organizations.base_currency_code`
- `organization_currencies.currency_code`
- `branches (organization_id, is_active)`
- `branch_stages.stage`
- `academic_years (organization_id, is_active)`
- `attachments (organization_id, created_at)`
- `attachments (branch_id, created_at)`
- `audit_logs (organization_id, created_at)`
- `audit_logs (branch_id, created_at)`

Task 006 adds:

- `exchange_rates (organization_id, effective_from)`
- `exchange_rates (organization_id, quote_currency_code, effective_from)`
- `attachments (organization_id, branch_id, created_at)`
- `audit_logs (entity_type, entity_id, created_at)`
- partial unique `academic_years (organization_id) WHERE is_active = 1`

## 6. Append-only audit

The Task 006 migration creates:

```sql
CREATE TRIGGER audit_logs_no_update BEFORE UPDATE ON audit_logs ...
CREATE TRIGGER audit_logs_no_delete BEFORE DELETE ON audit_logs ...
```

Both triggers abort with `audit_logs is append-only`. Tests verify that update and delete fail. A
correction must be a new audit row; historical audit evidence is not silently rewritten.

## 7. Cross-organization branch protection

`attachments` and `audit_logs` were rebuilt with composite foreign keys:

```sql
FOREIGN KEY (organization_id, branch_id)
REFERENCES branches (organization_id, id)
```

This prevents an organization-A record from pointing to a branch owned by organization B even if
application validation is bypassed. A null `branch_id` is allowed for organization-level records.

## 8. Academic-year invariants

- `ends_on > starts_on` is a CHECK constraint.
- At most one active year per organization is enforced by a partial unique index.
- A second active year returns a unique-constraint error; the application must explicitly deactivate
  the old year in a transaction.
- Existing databases with invalid dates or multiple active years will fail migration safely; resolve
  the data before retrying, after taking a verified backup.

## 9. Exchange-rate checks

`rate` is text, not REAL. The check rejects signs, exponent notation, empty values, multiple decimal
points, zero, and values longer than 40 characters. The application still must:

- validate ISO currency codes;
- ensure the rate is positive and within the approved precision;
- ensure effective intervals do not overlap according to business policy;
- copy the exact rate into future transaction snapshots.

## 10. Task 007 security constraints and triggers

- `users.email` is normalized lowercase and globally unique so login is unambiguous.
- `users.password_hash` must be an Argon2id hash; `failed_login_count` and `locked_until` are
  bounded.
- `roles.code` and `permissions.code` use a lowercase module/action format.
- `user_roles`, `user_branch_access`, `sessions`, and `password_reset_tokens` use composite
  organization foreign keys so a row cannot cross organizations.
- `sessions.token_hash` and `sessions.csrf_token_hash` must be 64-character lowercase hex; session
  expiry ordering is checked.
- `password_reset_tokens.token_hash` must be 64-character lowercase hex.
- `login_attempts` and `audit_logs` reject `UPDATE`/`DELETE`; they are append-only.
- `user_roles` and `user_branch_access` are composite-keyed to prevent duplicate assignments.

## 10.1 Task 008 user-management constraints and triggers

- `users.username` is globally unique when present; `users.employee_number` is unique per
  organization when present.
- `users.person_profile_id` is unique and uses a composite organization foreign key, so one profile
  cannot be linked to two accounts and cannot cross organizations.
- `users.default_branch_id` uses a composite organization/branch foreign key; application services
  also require the default branch to be inside the actor's authority and, for branch-scoped
  accounts, inside the assigned branch set.
- `person_profiles` has a composite organization/branch foreign key and a unique
  `(organization_id, profile_type, reference_code)` key. Indexes cover organization/profile type and
  organization/branch.
- `guardian_student_links` uses composite organization/profile foreign keys and a primary key on
  `(organization_id, guardian_profile_id, student_profile_id)`. Triggers reject linking a profile
  that is not a guardian or student, and reject guardian and student being the same profile.
- Task 008 triggers also normalize email/username casing on insert/update and enforce the minimal
  profile-type vocabulary. They do not replace application authorization checks.
- Existing append-only audit and login-attempt triggers remain in force. User, role, profile,
  branch-access, lock, session, and password-reset administration actions write audit events.

## 10.2 Task 009 academic constraints

- `educational_stages` is unique per organization code, English name, and Arabic name. `grades` is
  unique per stage code/name. `academic_terms` is unique per year code/name.
- `academic_terms` has `ends_on > starts_on`; application validation requires the term to stay
  inside its academic year and prevents overlapping terms in the same year.
- `classrooms.capacity` is positive when present. `sections.capacity` is positive and the application
  rejects reducing it below `enrolled_count`.
- `sections` and `classrooms` use composite organization/branch foreign keys. `sections` also uses
  composite organization/year and organization/grade foreign keys.
- `branch_stages` uses composite organization/branch and organization/stage foreign keys. The
  service verifies the grade's stage is offered by the section's branch.
- `school_calendars` is unique per branch; `school_calendar_days` is unique per calendar/weekday and
  constrains weekday to 0–6. At least one working day is enforced by the service.
- `academic_calendar_events` allows `ends_on = starts_on` for a one-day event. A null `branch_id`
  means organization-wide.
- The one-active-academic-year partial unique index remains in force. Academic writes write audit
  events; no academic table is append-only.

## 10.3 Task 010 admission and enrollment constraints

- `admission_applications` is unique per organization application number. Branch, year, stage, and
  grade use composite organization foreign keys; the service verifies the branch offers the stage
  and the grade belongs to the stage.
- `students` is unique per organization student number and per person profile. Gender and status are
  constrained by CHECK constraints. Branch and person-profile references are organization-scoped.
- `guardians` is unique per organization guardian number and person profile. A guardian may be
  organization-wide (`branch_id = NULL`) or branch-scoped.
- `student_enrollments` is unique per organization enrollment number. A partial unique index allows
  at most one `ACTIVE` enrollment per student. Section, year, stage, grade, and branch references are
  organization-scoped; the service enforces capacity inside the write transaction.
- `enrollment_transfers` records from/to enrollment, section, grade, branch, and year. The service
  rejects cross-organization targets and capacity overflow.
- `admission_application_documents` has a unique `(application_id, category_id, version)`. A partial
  unique index allows at most one current document per application/category. A trigger rejects
  updates to organization, application, attachment, category, and version identity fields.
- `guardian_student_links` rejects linking a profile that is not a guardian/student and rejects a
  guardian linked to itself. A partial unique index allows at most one primary guardian per student.
- `number_sequences` is read and incremented inside the same transaction as the row that consumes
  the number, preventing duplicate application/student/guardian numbers.
- Admission, student, guardian, document, and enrollment writes write audit events. Application
  events, decisions, student status history, and transfers are history records and are not updated
  in place.

## 10.4 Task 012 attendance constraints

- `attendance_configurations` is unique per organization and branch. Insert and update triggers
  require `mode` in `DAILY`/`PERIOD`, `HH:MM` times, non-negative late/early thresholds, and
  repeated/consecutive thresholds of at least 1. The service additionally rejects `PERIOD` and
  requires the end time to be after the start time.
- `attendance_registers` is unique per organization, section, attendance date, and mode. Triggers
  require a known status, non-negative counts with `recorded_count <= expected_count`, and a
  non-empty exception reason when `is_exception` is true.
- A delete trigger rejects all `attendance_registers` deletes. An update trigger blocks changes while
  a register remains `FINALIZED`; reopening first changes the status to `REOPENED`, and every
  transition is written to `attendance_register_status_history`.
- `attendance_records` is unique per organization/register/student and per
  organization/student/date/mode. Triggers require a known status, `HH:MM` arrival and
  early-departure times, and non-negative minute fields.
- A delete trigger rejects all `attendance_records` deletes. Update and insert triggers reject
  changes while the parent register is `FINALIZED`. `version` supports compare-and-swap updates in
  the service.
- `attendance_record_history` and `attendance_register_status_history` are append-only; triggers
  reject updates and deletes.
- `attendance_excuses` has a partial unique index allowing at most one active
  (`SUBMITTED`, `UNDER_REVIEW`, or `APPROVED`) excuse per attendance record. Triggers require a
  known status, `date_from <= date_to`, and a non-empty reason. A delete trigger rejects excuses.
- `attendance_excuse_documents` is unique per excuse and attachment and rejects deletes.
  `attendance_excuse_status_history` is append-only.
- `attendance_notifications` is unique per organization, user, and dedupe key. Triggers require
  `UNREAD` or `READ`. Notifications are internal rows; no external delivery table exists.
- Period attendance has no tables. `mode` is a reserved migration path only, and the service rejects
  `PERIOD` until an approved timetable/period model exists.

## 10.5 Task 013 examination constraints

- `subjects` and `grading_scales` are unique per organization code, English name, and Arabic name.
- `grading_scale_bands` is unique per scale and minimum basis point. A CHECK enforces
  `min_basis_points >= 0`, `max_basis_points <= 10000`, and `min <= max`. The service also rejects
  overlapping bands inside a scale.
- `exams` is unique per organization, section, academic year, and code. Composite foreign keys keep
  branch, year, section, term, grading scale, and actor references inside the organization. A CHECK
  limits `status` to `DRAFT`, `PUBLISHED`, or `CLOSED` and `version` to at least 1.
- `exam_subjects` is unique per exam and subject. A CHECK requires `max_mark_centi > 0` and an
  optional `pass_mark_centi` between 0 and the maximum.
- `exam_marks` is unique per exam subject and student. A CHECK requires a non-negative score and
  rejects an absent mark that also carries a score. `version` is at least 1.
- `exam_mark_history` and `exam_status_history` are append-only; triggers reject updates and
  deletes. A CHECK limits change types and status values.
- A trigger rejects deletes from `exam_marks`; corrections must be recorded as updates plus history.
- Marks are written only while the exam is `DRAFT`; the service enforces the lifecycle and
  optimistic version check. Cross-branch access is enforced in application code.

## 10.6 Task 013 lifecycle constraints

- `exam_periods` is unique per organization, branch, academic year, and code. A CHECK limits status
  to `DRAFT`, `PUBLISHED`, or `CANCELLED` and requires a cancel reason when cancelled.
- `assessment_categories` is unique per organization code/name. It is soft-deactivated, not deleted.
- `exam_mark_registers` is unique per organization and exam subject. Counts are non-negative and
  entered count cannot exceed expected count. A CHECK limits status to `DRAFT`, `SUBMITTED`,
  `APPROVED`, `RETURNED`, or `LOCKED`.
- `exam_subject_teachers` is unique per exam subject and user. Assignment is optional; when any row
  exists, non-admin mark entry is limited to assigned teachers in application code.
- `exam_makeups` has one row per original mark. A makeup mark is unique. The original mark is never
  overwritten. Status is `REQUESTED`, `APPROVED`, `SCHEDULED`, `COMPLETED`, or `CANCELLED`.
- `result_batches` is unique per organization, section, academic year, term, and code. Status is
  `CALCULATED`, `APPROVED`, `PUBLISHED`, `LOCKED`, or `REVOKED`. Supersession links are nullable and
  point to another batch in the same organization.
- `result_batch_students` and `result_batch_subjects` are unique per batch/student and
  batch/student/subject. Totals are integer hundredths; percentages are basis points. Published
  batches are read-only in application code.
- Application code enforces register state transitions, approved-only result calculation, weight
  totals of 10000 basis points, self-approval restrictions, and branch isolation. Database triggers
  do not implement the permission matrix.

## 11. What is not enforced

- Cross-branch authorization roles are enforced in application code plus composite foreign keys;
  database triggers do not implement the permission matrix.
- Student enrollment uniqueness is enforced by a partial unique index for `ACTIVE` rows; the
  application service enforces the state machine.
- Payment idempotency and allocation balance: no invoice/payment tables exist yet.
- Overlapping exchange-rate intervals: no approved business policy yet; application validation and
  tests must be added with the finance module.
- Admission, student, enrollment, attendance, exam, and mark status transitions are enforced in application code,
  not by a database state-machine trigger. Unknown status strings are rejected by validation/CHECK
  constraints.
- Official pass/fail, promotion, retention, rank, report-card, and transcript rules are not enforced
  because no such rule has been approved.
- Period attendance tables and timetable rules: not implemented; daily attendance only.
- Backup encryption: not implemented.
