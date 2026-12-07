# Contracts and Assignments

## Contracts

`HrContract` stores the contract number, employee, contract type, start and end dates, job title,
branch, department, working hours, status, renewal link, notes, and optional document attachments.

Statuses are `DRAFT`, `UNDER_REVIEW`, `APPROVED`, `ACTIVE`, `EXPIRED`, `RENEWED`, `TERMINATED`, and
`CANCELLED`. Transitions are explicit in `HR_CONTRACT_TRANSITIONS`; ad-hoc status writes are not
accepted.

`renewContract` creates a new active contract, marks the original as `RENEWED`, and links the new
contract to the original through `previousContractId`. The original row and its history remain.

Expiry reports use `endDate` and status. The module does not send external notifications.

## Organizational structure

- `HrDepartment` supports `DEPARTMENT`, `SECTION`, and `UNIT` types and an optional parent.
- `HrJobTitle` and `HrJobGrade` are organization-wide configuration.
- `HrEmploymentAssignment` records branch, department, job title, grade, reporting manager,
  assignment type, effective dates, reason, approver, and primary flag.

Assignments are historical. A new primary assignment closes the prior primary assignment instead
of overwriting it. Additional responsibilities can be recorded with `isPrimary = false`.

A branch is not a department. Branch access and department membership are separate checks.

## Permissions

`hr.contract.manage`, `hr.assignment.manage`, and `hr.employee.view`.
