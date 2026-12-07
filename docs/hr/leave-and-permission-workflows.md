# Leave and Permission Workflows

## Configuration

`HrLeaveType` supports configurable categories such as annual, sick, emergency, unpaid, maternity,
paternity, official, and other. Categories are suggestions, not a closed hard-coded list.

`HrLeavePolicy` stores entitlement days, accrual period, carry-over limit, notice period, maximum
consecutive days, document requirement, and effective dates. Policy values are configured by
authorized HR users; the module does not assume legal entitlements.

## Balances

`HrLeaveBalance` is keyed by employee, leave type, and period. It stores entitled, accrued,
carried-over, adjustment, used, and pending days. Submitting a request reserves pending days;
approval converts pending days to used days; rejection or cancellation releases pending days.

## Requests

Statuses are `DRAFT`, `SUBMITTED`, `UNDER_REVIEW`, `APPROVED`, `REJECTED`, `CANCELLED`, and
`COMPLETED`. Transitions are explicit. Rejection requires a reason. Overlapping requests and
insufficient balances are rejected. Partial-day requests require configured start and end times.

## Permissions and short absences

Permission requests record a type, date, start and end time, minutes, reason, and review decision.
They use the same branch isolation and audit rules as leave.

## Permissions

`hr.leave.view`, `hr.leave.manage`, `hr.leave.approve`, `hr.self.view`, and `hr.self.request`.
Employees can only submit for their own linked employee record.
