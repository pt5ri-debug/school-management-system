# Schema Overview

## 1. Scope

Task 006 finalizes the **foundation schema** for the current local-first architecture. It does not
create student, attendance, examination, finance, accounting, HR, payroll, portal, or
authentication workflow tables. Those domains remain deferred to their approved phases.

The actual schema has nine application tables plus Prisma's `_prisma_migrations` table.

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
| `audit_logs`              | `AuditLog`             | Organization + optional branch | Append-only operational audit                                              |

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
- Cross-branch authorization is **not implemented**; it is deferred to Task 004/Phase 1.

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
| `User`, `Role`, `Permission`, `UserRole`, `RolePermission`, `UserBranchAccess`, `UserSession`              | Phase 1 / Task 004  | Authentication and cross-branch authorization are not implemented.                                                               |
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
