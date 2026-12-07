# Schema Overview

## 1. Scope

Task 006 finalized the **foundation schema**; Task 007 adds the identity and security foundation;
Task 008 adds account categories, minimal person profiles, and guardian/student profile links;
Task 009 adds academic structure configuration; Task 010 adds student admission, guardian, document,
and enrollment records; Task 011 adds student-affairs records; Task 012 adds daily attendance,
absence excuses, and attendance notifications; Task 013 adds organization/currency settings,
subjects, grading scales, exam periods, assessment categories, schedules, marks registers, makeups,
weighted result batches, publication snapshots, and append-only exam history. Finance, accounting,
HR, payroll, period attendance, report cards, transcripts, and general portal tables remain deferred
to their approved phases.

The actual schema has the foundation tables, the Task 007 identity/security tables, the Task 008
profile tables, the Task 009 academic configuration tables, the Task 010 admission/enrollment
tables, the Task 011 student-affairs tables, the Task 012 attendance tables, and the Task 013
examination tables. The Task 012 attendance tables are documented in the
[data dictionary](data-dictionary.md) and [constraints](constraints-and-indexes.md). The Task 011
module is described in the [student-affairs README](../student-affairs/README.md).

## 2. Actual tables

| Table                                | Model                             | Scope                          | Purpose                                                                    |
| ------------------------------------ | --------------------------------- | ------------------------------ | -------------------------------------------------------------------------- |
| `currencies`                         | `Currency`                        | Global reference               | ISO 4217 code, names, minor units, active flag                             |
| `organizations`                      | `Organization`                    | Tenant root                    | School organization, locale, time zone, base currency, precision, rounding |
| `organization_currencies`            | `OrganizationCurrency`            | Organization                   | Enabled currencies and precision overrides                                 |
| `branches`                           | `Branch`                          | Organization                   | Branch identity and time-zone override                                     |
| `branch_stages`                      | `BranchStage`                     | Branch                         | Kindergarten, Primary, Preparatory, Secondary                              |
| `academic_years`                     | `AcademicYear`                    | Organization                   | Year name, start/end, active flag                                          |
| `academic_terms`                     | `AcademicTerm`                    | Organization + year            | Term code/names, dates, display order, active flag                         |
| `educational_stages`                 | `EducationalStage`                | Organization                   | Configurable stage catalog with English/Arabic names                       |
| `grades`                             | `Grade`                           | Organization + stage           | Grade catalog with display order and active flag                           |
| `classrooms`                         | `Classroom`                       | Organization + branch          | Optional branch room and capacity                                          |
| `sections`                           | `Section`                         | Organization + branch + year   | Class section, grade, optional classroom, capacity, enrolled count, status |
| `school_calendars`                   | `SchoolCalendar`                  | Organization + branch          | Branch working-week header                                                 |
| `school_calendar_days`               | `SchoolCalendarDay`               | Organization + calendar        | Weekday 0–6 and working flag                                               |
| `academic_calendar_events`           | `AcademicCalendarEvent`           | Organization + optional branch | Holiday, closure, event, or other calendar entry                           |
| `exchange_rates`                     | `ExchangeRate`                    | Organization                   | Historical exact rate configuration                                        |
| `attachments`                        | `Attachment`                      | Organization + optional branch | Local file metadata, SHA-256, storage path                                 |
| `audit_logs`                         | `AuditLog`                        | Organization + optional branch | Append-only operational and security audit                                 |
| `users`                              | `User`                            | Organization                   | Local account, Argon2id hash, lockout state, all-branches flag             |
| `roles`                              | `Role`                            | Organization                   | Role code, English/Arabic names, system flag                               |
| `permissions`                        | `Permission`                      | Global reference               | Permission code, module, action                                            |
| `user_roles`                         | `UserRole`                        | Organization                   | Composite user/role assignment                                             |
| `role_permissions`                   | `RolePermission`                  | Role                           | Role-to-permission link                                                    |
| `user_branch_access`                 | `UserBranchAccess`                | Organization + branch          | Explicit branch access                                                     |
| `sessions`                           | `Session`                         | Organization                   | Hashed session/CSRF token, expiry, revocation                              |
| `login_attempts`                     | `LoginAttempt`                    | Organization (optional)        | Append-only authentication attempts                                        |
| `password_reset_tokens`              | `PasswordResetToken`              | Organization                   | Hashed one-time reset token                                                |
| `person_profiles`                    | `PersonProfile`                   | Organization + optional branch | Minimal staff/teacher/student/guardian identity link                       |
| `guardian_student_links`             | `GuardianStudentLink`             | Organization                   | Guardian-to-student association with contact flags                         |
| `number_sequences`                   | `NumberSequence`                  | Organization                   | Atomic application/student/guardian number counters                        |
| `admission_settings`                 | `AdmissionSetting`                | Organization                   | Number prefixes and admission policy                                       |
| `admission_document_categories`      | `AdmissionDocumentCategory`       | Organization                   | Configurable required/optional document catalog                            |
| `admission_applications`             | `AdmissionApplication`            | Organization + branch          | Application snapshot before a student exists                               |
| `admission_application_events`       | `AdmissionApplicationEvent`       | Organization + application     | Workflow event timeline                                                    |
| `admission_decisions`                | `AdmissionDecision`               | Organization + application     | Approve/reject/waitlist/withdraw decisions                                 |
| `admission_application_documents`    | `AdmissionApplicationDocument`    | Organization + application     | Document metadata, version, review state                                   |
| `students`                           | `Student`                         | Organization + branch          | Student profile created by approval                                        |
| `student_status_history`             | `StudentStatusHistory`            | Organization + student         | Append-only administrative status history                                  |
| `guardians`                          | `Guardian`                        | Organization + optional branch | Guardian record linked to a person profile                                 |
| `student_enrollments`                | `StudentEnrollment`               | Organization + branch          | Enrollment, transfer, withdrawal, re-admission history                     |
| `enrollment_transfers`               | `EnrollmentTransfer`              | Organization + branch          | Section/grade/branch transfer detail                                       |
| `attendance_configurations`          | `AttendanceConfiguration`         | Organization + branch          | Branch attendance policy and internal notification preferences             |
| `attendance_registers`               | `AttendanceRegister`              | Organization + branch + year   | Daily register for one section/date/mode and finalization unit             |
| `attendance_records`                 | `AttendanceRecord`                | Organization + branch + year   | Per-student daily status, times, minutes, remarks, and version             |
| `attendance_record_history`          | `AttendanceRecordHistory`         | Organization + record          | Append-only record change history                                          |
| `attendance_register_status_history` | `AttendanceRegisterStatusHistory` | Organization + register        | Append-only register lifecycle history                                     |
| `attendance_excuses`                 | `AttendanceExcuse`                | Organization + branch          | Absence excuse workflow and decision fields                                |
| `attendance_excuse_documents`        | `AttendanceExcuseDocument`        | Organization + excuse          | Attachment links for an excuse                                             |
| `attendance_excuse_status_history`   | `AttendanceExcuseStatusHistory`   | Organization + excuse          | Append-only excuse decision history                                        |
| `attendance_notifications`           | `AttendanceNotification`          | Organization + optional branch | Internal per-user notification with dedupe key                             |
| `subjects`                           | `Subject`                         | Organization                   | Organization-wide subject catalog                                          |
| `grading_scales`                     | `GradingScale`                    | Organization                   | Organization-wide grading scale                                            |
| `grading_scale_bands`                | `GradingScaleBand`                | Organization + scale           | Percentage band in basis points with bilingual label                       |
| `exams`                              | `Exam`                            | Organization + branch + year   | Section assessment with lifecycle, schedule, period, and optional scale    |
| `exam_subjects`                      | `ExamSubject`                     | Organization + exam            | Subject offering with maximum and optional configured pass mark            |
| `exam_marks`                         | `ExamMark`                        | Organization + branch          | Exact per-student mark with status, excuse, absence, and version           |
| `exam_mark_history`                  | `ExamMarkHistory`                 | Organization + mark            | Append-only mark entry/correction history                                  |
| `exam_status_history`                | `ExamStatusHistory`               | Organization + exam            | Append-only lifecycle history                                              |
| `assessment_categories`              | `AssessmentCategory`              | Organization                   | Assessment category catalog                                                |
| `exam_periods`                       | `ExamPeriod`                      | Organization + branch + year   | Examination window with optional term and cancellation                     |
| `exam_mark_registers`                | `ExamMarkRegister`                | Organization + branch          | Per-subject submission/review/approval/lock unit                           |
| `exam_subject_teachers`              | `ExamSubjectTeacher`              | Organization + exam subject    | Optional teacher assignment for mark entry                                 |
| `exam_makeups`                       | `ExamMakeup`                      | Organization + branch          | Makeup request linked to an original mark                                  |
| `result_batches`                     | `ResultBatch`                     | Organization + branch + year   | Weighted section result batch with lifecycle and supersession              |
| `result_batch_students`              | `ResultBatchStudent`              | Organization + batch           | Immutable per-student result snapshot                                      |
| `result_batch_subjects`              | `ResultBatchSubject`              | Organization + batch           | Immutable per-student/subject result snapshot                              |

## 3. Relationships

```text
Currency 1 ─── * Organization (base currency)
Currency 1 ─── * OrganizationCurrency
Organization 1 ─── * OrganizationCurrency
Organization 1 ─── * Branch
Branch 1 ─── * BranchStage
Organization 1 ─── * AcademicYear
AcademicYear 1 ─── * AcademicTerm
Organization 1 ─── * EducationalStage
EducationalStage 1 ─── * Grade
Branch * ─── * EducationalStage (BranchStage)
Branch 1 ─── * Classroom
Branch 1 ─── * Section
AcademicYear 1 ─── * Section
Grade 1 ─── * Section
Classroom 0..1 ─── * Section
Branch 1 ─── 0..1 SchoolCalendar
SchoolCalendar 1 ─── * SchoolCalendarDay
Organization 1 ─── * AcademicCalendarEvent
Branch 0..1 ─── * AcademicCalendarEvent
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
Organization 1 ─── * Student
Branch 1 ─── * Student
Student 1 ─── * StudentEnrollment
Section 1 ─── * StudentEnrollment
Student 1 ─── * StudentStatusHistory
Student 1 ─── * Guardian (through GuardianStudentLink)
Organization 1 ─── * AdmissionApplication
Branch 1 ─── * AdmissionApplication
AdmissionApplication 1 ─── * AdmissionApplicationDocument
AdmissionApplication 1 ─── * AdmissionApplicationEvent
AdmissionApplication 1 ─── * AdmissionDecision
StudentEnrollment 1 ─── * EnrollmentTransfer
Organization 1 ─── * AttendanceConfiguration
Branch 1 ─── 0..1 AttendanceConfiguration
Section 1 ─── * AttendanceRegister
AcademicYear 1 ─── * AttendanceRegister
AttendanceRegister 1 ─── * AttendanceRecord
Student 1 ─── * AttendanceRecord
StudentEnrollment 1 ─── * AttendanceRecord
AttendanceRecord 1 ─── * AttendanceRecordHistory
AttendanceRegister 1 ─── * AttendanceRegisterStatusHistory
Student 1 ─── * AttendanceExcuse
AttendanceRecord 0..1 ─── * AttendanceExcuse
AttendanceExcuse 1 ─── * AttendanceExcuseDocument
AttendanceExcuse 1 ─── * AttendanceExcuseStatusHistory
User 1 ─── * AttendanceNotification
User 1 ─── * LoginAttempt
User 1 ─── * PasswordResetToken
Organization 1 ─── * PersonProfile
Branch 0..1 ─── * PersonProfile
User 0..1 ─── PersonProfile (profile link)
PersonProfile * ─── * PersonProfile (GuardianStudentLink)
Organization 1 ─── * Subject
Subject 1 ─── * ExamSubject
Organization 1 ─── * GradingScale
GradingScale 1 ─── * GradingScaleBand
GradingScale 1 ─── * Exam
Section 1 ─── * Exam
AcademicTerm 0..1 ─── * Exam
Exam 1 ─── * ExamSubject
Exam 1 ─── * ExamMark
ExamSubject 1 ─── * ExamMark
Student 1 ─── * ExamMark
StudentEnrollment 1 ─── * ExamMark
ExamMark 1 ─── * ExamMarkHistory
Exam 1 ─── * ExamStatusHistory
```

`Attachment` and `AuditLog` are organization-owned. When `branch_id` is present, the composite
foreign key requires that branch to belong to the same organization. A null `branch_id` represents
an organization-level record.

## 4. Organization and branch isolation

- `Organization` is the tenant root.
- `Branch.organization_id` is required.
- Branch codes are unique per organization, not globally.
- Academic years, terms, educational stages, and grades are organization-scoped.
- Classrooms, sections, school calendars, and branch-specific calendar events carry
  `organization_id` and `branch_id`.
- `BranchStage` uses composite foreign keys to prevent offering a stage from another organization.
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
| `Timetable`, `TimetableSlot`                                                                               | Phase 2 follow-up   | Timetable rules require school approval; subjects now exist.                                                                     |
| `Student`/guardian portal accounts and self-service authorization                                          | Phase 6             | Portal identity and consent rules require approval; Task 010 records are administrative.                                         |
| Period attendance (`AttendancePeriodRecord`, timetable/period tables)                                      | Phase 3 follow-up   | Daily attendance exists; period attendance needs an approved timetable/period model.                                             |
| `StudentGrade`, `ReportCard`, `Transcript`                                                                 | Phase 4 follow-up   | Official pass/fail, promotion, report-card, and transcript rules require school/jurisdiction approval.                           |
| `FeeCategory`, `FeeStructure`, `StudentInvoice`, `InvoiceItem`, `Payment`, `PaymentAllocation`, `Discount` | Phase 5             | Fee, tax, accounting, and allocation rules require approval.                                                                     |
| `DatabaseBackupLog`                                                                                        | Operations decision | Backup metadata is currently the verified filesystem manifest; a database log is unavailable after database loss.                |

## 7. Source of truth

- `apps/web/prisma/schema.prisma` defines Prisma models and relations.
- `apps/web/prisma/migrations/*/migration.sql` is the source of truth for SQLite constraints,
  partial indexes, triggers, and table rebuilds that Prisma cannot express.
- `docs/database/data-dictionary.md` describes actual columns.
- `docs/database/constraints-and-indexes.md` lists actual database protections.
