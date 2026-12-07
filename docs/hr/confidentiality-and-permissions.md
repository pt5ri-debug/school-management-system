# Confidentiality and Permissions

## Authorization model

All HR routes use the existing session, CSRF, and permission helpers. Unsafe cookie-authenticated
requests call same-origin and CSRF checks. Every service resolves branch access from the session.

Client-supplied `organizationId`, `branchId`, `employeeId`, `managerId`, `reviewerId`, and role
names are never accepted as authorization proof.

## Permission catalog

- `hr.dashboard.view`
- `hr.settings.manage`
- `hr.employee.view`
- `hr.employee.create`
- `hr.employee.update`
- `hr.employee.confidential.view`
- `hr.contract.manage`
- `hr.assignment.manage`
- `hr.attendance.view`
- `hr.attendance.manage`
- `hr.attendance.correction.approve`
- `hr.leave.view`
- `hr.leave.manage`
- `hr.leave.approve`
- `hr.evaluation.view`
- `hr.evaluation.manage`
- `hr.evaluation.confidential.view`
- `hr.training.view`
- `hr.training.manage`
- `hr.document.view`
- `hr.document.manage`
- `hr.request.view`
- `hr.request.manage`
- `hr.letter.issue`
- `hr.teacher.manage`
- `hr.report.view`
- `hr.report.export`
- `hr.self.view`
- `hr.self.request`

The migration inserts all permissions and grants them to both `ADMIN` and `administrator` role codes.
New permissions must follow the same rule.

## Confidential data

- Confidential employee notes require `hr.employee.confidential.view`.
- Final evaluation scores and confidential reviewer comments require
  `hr.evaluation.confidential.view`.
- Salary and compensation fields are not implemented. No salary values are collected or exposed.
- General employee reports exclude confidential notes and evaluation detail.
- Document downloads require `hr.document.view` and branch access. Access is audited.
- CSV export requires both `hr.report.view` and `hr.report.export`.

## Employee self-service

`/[locale]/hr` and `/api/v1/hr/me/*` are limited to the authenticated user's linked employee
record. Employees cannot read another employee's record, even with `hr.employee.view`, unless the
normal branch-scoped administrative permissions and branch access also apply.
