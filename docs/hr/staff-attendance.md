# Staff Attendance

Staff attendance is separate from student attendance. It uses `HrStaffAttendance`,
`HrWorkSchedule`, and `HrAttendanceCorrection`.

## Recording

A record contains employee, branch, date, check-in and check-out timestamps, status, late and early
departure minutes, overtime minutes, source, and the responsible user.

Sources are `MANUAL`, `IMPORT`, and `SYSTEM`. Manual authorized entry is implemented. Import is
limited to the service boundary; no biometric hardware or cloud attendance service is required.

Statuses include `PRESENT`, `LATE`, `EARLY_DEPARTURE`, `ABSENT`, `ON_LEAVE`, `HOLIDAY`, `REMOTE`,
and `PARTIAL`. Missing check-in data is not converted to absence automatically.

## Corrections

An employee or authorized HR user submits a correction with requested times or status and a
mandatory reason. An approver with `hr.attendance.correction.approve` approves or rejects it.
Approval updates the attendance row and writes an audit event with before/after values. Correction
rows and status history are append-only.

## Work schedules

Schedules are branch data: working days, start and end time, break minutes, grace minutes, required
minutes, default flag, and active flag. Defaults are seeded per branch but remain editable.

## Permissions

`hr.attendance.view`, `hr.attendance.manage`, and `hr.attendance.correction.approve`.
Employees use `hr.self.view` and `hr.self.request` for their own records and correction requests.
