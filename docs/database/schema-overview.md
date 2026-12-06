# Schema Overview

## 1. Scope

Task 006 finalized the **foundation schema**; Task 007 adds the identity and security foundation;
Task 008 adds account categories, minimal person profiles, and guardian/student profile links. It
does not create student, attendance, examination, finance, accounting, HR, payroll, or portal
tables. Those domains remain deferred to their approved phases.

The actual schema has the foundation tables, the Task 007 identity/security tables, and the Task 008
profile tables.

## 2. Actual tables

| Table                     | Model                  | Scope                          | Purpose                                                                    |
| ------------------------- | ---------------------- | ------------------------------ | -------------------------------------------------------------------------- |
| `currencies`              | `Currency`             | Global reference               | ISO 4217 code, names, minor units, active flag                             |
| `organizations`           | `Organization`         | Tenant root                    | School organization, locale, time zone, base currency, precision, rounding |
| `organization_currencies` | `OrganizationCurrency` | Organization                   | Enabled currencies and precision overrides                                 |
| `branches`                | `Branch`               | Organization                   | Branch identity and time-zone override                                     |
| `branch_stages`           | `BranchStage`          | Branch                         | Kindergarten, Primary, Preparatory, Secondary                              |
| `academic_years`          | `AcademicYear`         | Organization                   | Year name, start/end, active flag                                          |
| `exchange_rates`          | `ExchangeRate`         | Organization                   | Historical exact rate configuration                                        |
| `attachments`             | `Attachment`           | Organization + optional branch | Local file metadata, SHA-256, storage path                                 |
| `audit_logs`              | `AuditLog`             | Organization + optional branch | Append-only operational and security audit                                 |
| `users`                   | `User`                 | Organization                   | Local account, Argon2id hash, lockout state, all-branches flag             |
| `roles`                   | `Role`                 | Organization                   | Role code, English/Arabic names, system flag                               |
| `permissions`             | `Permission`           | Global reference               | Permission code, module, action                                            |
| `user_roles`              | `UserRole`             | Organization                   | Composite user/role assignment                                             |
| `role_permissions`        | `RolePermission`       | Role                           | Role-to-permission link                                                    |
| `user_branch_access`      | `UserBranchAccess`     | Organization + branch          | Explicit branch access                                                     |
| `sessions`                | `Session`              | Organization                   | Hashed session/CSRF token, expiry, revocation                              |
| `login_attempts`          | `LoginAttempt`         | Organization (optional)        | Append-only authentication attempts                                        |
| `password_reset_tokens`   | `PasswordResetToken`   | Organization                   | Hashed one-time reset token                                                |
| `person_profiles`         | `PersonProfile`        | Organization + optional branch | Minimal staff/teacher/student/guardian identity link                       |
| `guardian_student_links`  | `GuardianStudentLink`  | Organization                   | Guardian-to-student profile association                                    |

## 3. Relationships

```text
Currency 1 ─── * Organization (base currency)
Currency 1 ─── * OrganizationCurrency
Organization 1 ─── * OrganizationCurrency
Organization 1 ─── * Branch
Branch 1 ─── * BranchStage
Organization 1 ─── * AcademicYear
Organization 1 ─── * ExchangeRate
Currency 1 ─── * ExchangeRate (base and quote roles)
Organization 1 ─── * Attachment
Branch 0..1 ─── * Attachment
Organization 1 ─── * AuditLog
Branch 0..1 ─── * AuditLog
Organization 1 ─── * User
Organization 1 ─── * Role
Role * ─── * Permission (RolePermission)
User * ─── * Role (UserRole)
User * ─── * Branch (UserBranchAccess)
User 1 ─── * Session
User 1 ─── * LoginAttempt
User 1 ─── * PasswordResetToken
Organization 1 ─── * PersonProfile
Branch 0..1 ─── * PersonProfile
User 0..1 ─── PersonProfile (profile link)
PersonProfile * ─── * PersonProfile (GuardianStudentLink)
```

`Attachment` and `AuditLog` are organization-owned. When `branch_id` is present, the composite
foreign key requires that branch to belong to the same organization. A null `branch_id` represents
an organization-level record.

## 4. Organization and branch isolation

- `Organization` is the tenant root.
- `Branch.organization_id` is required.
- Branch codes are unique per organization, not globally.
- Academic years and exchange rates are organization-scoped.
- Attachment and audit rows carry `organization_id`; branch-scoped rows also carry `branch_id`.
- The database rejects an attachment or audit row that combines organization A with branch B.
- Application queries must still include organization scope. Database constraints are a backstop,
  not a replacement for authorization.
- Cross-branch authorization is implemented with `UserBranchAccess` and `allBranches`; both are
  organization-scoped and checked server-side. Task 008 user administration is branch-scoped for
  actors without `allBranches`.
- `PersonProfile` carries only identity-linking metadata. It is not a student, staff, or health
  record.

## 5. Exchange-rate configuration

`ExchangeRate` stores:

- organization;
- base currency;
- quote currency;
- exact decimal rate as text;
- effective-from timestamp;
- optional effective-to timestamp;
- optional source.

The rate means `1 base currency = rate quote currency`. The table is historical configuration, not
a transaction. Future finance rows must copy the rate, source, timestamp, precision, and rounding
policy they used. Historical transactions must not be recalculated from a later rate.

## 6. Deferred tables and planned relationships

| Deferred table                                                                                             | Phase               | Reason                                                                                                                           |
| ---------------------------------------------------------------------------------------------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `OrganizationSettings`, `BranchSettings`                                                                   | Phase 1             | Current Organization/Branch columns hold approved settings; a key-value settings model needs approved keys and migration policy. |
| `AcademicTerm`                                                                                             | Phase 2             | Branch-specific calendars and term boundaries are an open decision.                                                              |
| `EducationStage`, `GradeLevel`, `Classroom`, `ClassSection`, `Subject`                                     | Phase 2             | Academic structure requires approved school rules and class/grade semantics.                                                     |
| `Student`, `Guardian`, `StudentGuardian`, `Admission`, `Enrollment`, `StudentTransfer`, `StudentDocument`  | Phase 2             | Student identity, privacy, and enrollment rules require approval.                                                                |
| `AttendanceRecord`, `AttendanceReason`                                                                     | Phase 3             | Attendance policy and calendar rules require school approval.                                                                    |
| `Exam`, `ExamSubject`, `GradingScale`, `StudentGrade`, `ReportCard`                                        | Phase 4             | Grading, promotion, and legal rules require school/jurisdiction approval.                                                        |
| `FeeCategory`, `FeeStructure`, `StudentInvoice`, `InvoiceItem`, `Payment`, `PaymentAllocation`, `Discount` | Phase 5             | Fee, tax, accounting, and allocation rules require approval.                                                                     |
| `DatabaseBackupLog`                                                                                        | Operations decision | Backup metadata is currently the verified filesystem manifest; a database log is unavailable after database loss.                |

## 7. Source of truth

- `apps/web/prisma/schema.prisma` defines Prisma models and relations.
- `apps/web/prisma/migrations/*/migration.sql` is the source of truth for SQLite constraints,
  partial indexes, triggers, and table rebuilds that Prisma cannot express.
- `docs/database/data-dictionary.md` describes actual columns.
- `docs/database/constraints-and-indexes.md` lists actual database protections.
