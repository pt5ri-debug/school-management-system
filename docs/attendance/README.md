# Attendance management (Task 012)

## Scope

This module adds daily attendance for enrolled students. It builds on the existing student,
enrollment, section, academic-year, and school-calendar records. It does not create a second student
master and does not implement period attendance without an approved timetable model.

Implemented workflows:

- one daily attendance register per section, academic year, date, and mode;
- expected-student snapshots from active enrollments on the attendance date;
- present, absent, late, excused-absence, and early-departure statuses;
- bulk marking of unrecorded students as present;
- register submission, finalization, and authorized reopening with a mandatory reason;
- append-only register-status and record-change history;
- absence excuses with review, approval, rejection, and return-for-correction transitions;
- branch attendance settings for school hours, late/early thresholds, completeness, reopening, and
  internal guardian notifications;
- branch, grade, section, student, monthly, term, and year reports plus CSV export;
- read-only guardian/student visibility for linked students;
- in-app attendance notifications for guardians and excuse reviewers.

Not implemented:

- period or subject attendance, because no accepted timetable or period model exists;
- external email, SMS, or push delivery;
- automatic promotion, legal absence rules, or jurisdiction-specific attendance policy;
- finance, payroll, examinations, grading, or accounting;
- cloud synchronization or offline-first operation;
- student health or other special-category data.

## Data model decisions

- `AttendanceRegister` is the finalization unit. Its unique key is organization, section, date, and
  mode. Opening the same register twice returns the existing row.
- `AttendanceRecord` is created for every eligible student, including `NOT_RECORDED`. The unique key
  is organization, register, and student. A second key prevents duplicate student/date/mode rows.
- The register stores `expected_count` and `recorded_count`. The service recalculates both from
  records inside the same transaction as each write.
- Records preserve `version` for compare-and-swap updates. A stale version is rejected instead of
  silently overwriting another user's change.
- `AttendanceRecordHistory` and `AttendanceRegisterStatusHistory` are append-only. SQLite triggers
  reject updates and deletes. Records, registers, excuses, and excuse documents also reject deletes.
- A finalized register is read-only. Reopening requires `attendance.register.reopen`, a reason, and
  a branch setting that allows reopening. Corrections after reopening create history rows.
- Approval of an absence excuse does not change the attendance record to `EXCUSED`. The original
  `ABSENT` status remains visible. Reports count approved excuses as excused absences and the rest
  as unexcused absences. This avoids rewriting the historical fact that the student was absent.
- A partial unique index prevents more than one active (`SUBMITTED`, `UNDER_REVIEW`, or `APPROVED`)
  excuse for the same attendance record.
- Attendance is daily only. The configuration and record tables include a `mode` field so a future
  approved timetable design can add period rows without rewriting daily history. `PERIOD` is not
  exposed in the UI or accepted by the current service layer.
- Notifications are internal rows tied to a user. Deduplication keys prevent repeated absence,
  late, early-departure, and excuse notifications for the same event.
- The module stores no health data. An excuse reason is a short administrative explanation, not a
  medical record.

## Attendance and working days

- A register can be opened only on a working day in the branch school calendar, unless the actor has
  `attendance.exception.record` and supplies an exception reason.
- Expected school days in reports are the branch working days in the requested range, excluding
  calendar events with holiday or closure types. School-specific holiday rules remain configuration.
- Attendance rate is `(present + late + early departure) / expected school days`. Excused and
  unexcused absences are reported separately. Unrecorded days are shown, not hidden.
- No time-zone conversion rule is invented. Dates are stored as date-only values and formatted in
  the organization/branch context by the application.

## Permissions

| Permission                     | Purpose                                              |
| ------------------------------ | ---------------------------------------------------- |
| `attendance.register.view`     | Open registers and record views.                     |
| `attendance.record.create`     | Open a register and create daily records.            |
| `attendance.record.update`     | Edit records before finalization or after reopening. |
| `attendance.record.bulk`       | Bulk mark unrecorded students.                       |
| `attendance.register.submit`   | Submit a register.                                   |
| `attendance.register.finalize` | Finalize a complete register.                        |
| `attendance.register.reopen`   | Reopen a finalized register with a reason.           |
| `attendance.exception.record`  | Open a register on a non-working day with a reason.  |
| `attendance.excuse.submit`     | Create and resubmit absence excuses.                 |
| `attendance.excuse.review`     | Start review and return excuses for correction.      |
| `attendance.excuse.approve`    | Approve excuses.                                     |
| `attendance.excuse.reject`     | Reject excuses with a reason.                        |
| `attendance.report.view`       | Read attendance reports.                             |
| `attendance.report.export`     | Export attendance reports as CSV.                    |
| `attendance.settings.manage`   | Manage branch attendance settings.                   |
| `attendance.parent.view`       | Read linked student attendance.                      |
| `attendance.notification.view` | Read the current user's attendance notifications.    |

The migration seeds these permissions and grants attendance permissions to the system administrator
role. It grants a narrower set to the system staff role. Custom roles receive only what an
administrator explicitly assigns. A role with `attendance.settings.manage` can read and update
attendance settings without also holding `attendance.register.view`.

The guardian/student self-service routes use a stronger link check instead of a role permission: the
authenticated account must be a `GUARDIAN` or `STUDENT` profile linked to the requested student.
`attendance.parent.view` and `attendance.notification.view` are seeded for future role policy but are
not required by the current link-based check. Notification reads are always limited to the current
user's own rows.

## API

Read routes:

- `GET /api/v1/admin/attendance/registers`
- `GET /api/v1/admin/attendance/registers/{id}`
- `GET /api/v1/admin/attendance/excuses`
- `GET /api/v1/admin/attendance/excuses/{id}`
- `GET /api/v1/admin/attendance/reports`
- `GET /api/v1/admin/attendance/reports/export`
- `GET /api/v1/admin/attendance/settings`
- `GET /api/v1/admin/students/{id}/attendance`
- `GET /api/v1/attendance/me/students`
- `GET /api/v1/attendance/me/students/{studentId}/attendance`
- `GET /api/v1/attendance/notifications`

Write routes use CSRF and same-origin checks:

- `POST /api/v1/admin/attendance/registers`
- `PATCH /api/v1/admin/attendance/registers/{id}/records/{recordId}`
- `POST /api/v1/admin/attendance/registers/{id}/bulk`
- `POST /api/v1/admin/attendance/registers/{id}/submit`
- `POST /api/v1/admin/attendance/registers/{id}/finalize`
- `POST /api/v1/admin/attendance/registers/{id}/reopen`
- `POST /api/v1/admin/attendance/excuses`
- `POST /api/v1/admin/attendance/excuses/{id}/action`
- `PATCH /api/v1/admin/attendance/settings`
- `POST /api/v1/attendance/notifications/{id}/read`

## UI

- `/{locale}/admin/attendance` — overview.
- `/{locale}/admin/attendance/registers` — register list, filters, and open-register form.
- `/{locale}/admin/attendance/registers/{id}` — register detail, record editor, submit, finalize,
  bulk mark, and reopen.
- `/{locale}/admin/attendance/excuses` — excuse list, create form, and review actions.
- `/{locale}/admin/attendance/reports` — summary, group, student, and event reports with CSV export.
- `/{locale}/admin/attendance/settings` — branch attendance settings.
- `/{locale}/admin/attendance/notifications` — internal notifications.
- `/{locale}/attendance/me` — read-only linked-student attendance for guardians and students.

## Local network boundary

Attendance runs inside the school's local network deployment or a separate cloud deployment
profile. Local network access is not offline synchronization. There is no bidirectional replication,
conflict resolution, or cloud mirror in this phase.
