# Maintenance Requests and Work Orders

## Request states

`DRAFT -> SUBMITTED -> UNDER_REVIEW -> APPROVED -> CONVERTED -> COMPLETED` with `REJECTED` and `CANCELLED` branches. Transitions are explicit; arbitrary status writes are not accepted.

Required request data includes branch, facility, category, priority, requester, description, location, safety flag, and operational impact. A reviewer can be the requester only when the branch setting `allowSelfApproval` is enabled.

## Work order states

`DRAFT -> APPROVED -> ASSIGNED -> SCHEDULED -> IN_PROGRESS -> COMPLETED -> AWAITING_VERIFICATION -> VERIFIED -> CLOSED` plus hold, waiting, cancellation, and `REOPEN` paths. Every transition writes `work_order_history` and `maintenance_events`.

Safety-critical work requires:

1. A passed inspection linked to the work order, or an approved safety exception with a reason.
2. A verifier with `maintenance.work_orders.verify`.

The creator cannot verify work when `requireSeparateApprover` is enabled.

## Materials

Materials are requested through `createStockIssue` in the existing procurement module. The facility module never writes stock rows or invoice rows directly. A work order must have an assigned employee (or the creator must be linked to an employee) before a stock issue can be raised.

## Costs

Cost lines store integer minor units and an enabled ISO 4217 currency. The `maintenance.costs.view` and `maintenance.costs.manage` permissions are separate from general work-order access. No salary, payroll, or accounting ledger is created.

## Notifications

Alerts use database-backed notifications only. There is no email, SMS, push, or cloud notification channel.
