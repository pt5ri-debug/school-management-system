# HR Management Overview

Task 017 adds a branch-scoped Human Resources module to the local-first school system. It reuses
the existing organization, branch, user, role, permission, audit, attachment, and finance
boundaries. It does not create a second authentication system, a payroll ledger, or a parallel
document store.

## Scope

Implemented:

- HR configuration: employee numbering, departments and units, job titles, job grades, employment
  types, contract types, employment statuses, work schedules, leave types, leave policies,
  document categories, and request types.
- Employee master records, professional data, employment history, assignments, notes, and secure
  documents.
- Contract lifecycle: draft, review, approval, activation, expiry, renewal, termination, and
  cancellation with append-only history.
- Staff attendance, corrections, permissions, leave balances, leave requests, and approval.
- Performance periods, templates, criteria, evaluations, scores, review, and approval.
- Training courses, attendees, certificates, and development plans.
- Employee HR requests and bilingual letter snapshots with reprint, cancellation, and supersession
  events.
- Employee self-service through `/[locale]/hr` and `/api/v1/hr/me/*`.
- HR reports, CSV export, and audit events.

Deferred: payroll, salary payments, accounting entries, official legal contract text, biometric
devices, GPS, and external messaging.

## Architectural boundaries

- Every HR row carries `organization_id`; branch-scoped rows also carry `branch_id`.
- Route handlers resolve the actor from the session and call services in `apps/web/lib/hr`.
- Services call `requireBranch`, `assertBranchAccess`, or `accessibleBranchIds`; client-supplied
  organization, branch, employee, manager, and reviewer IDs are never trusted as authorization.
- Employee authentication (`User`) and employment records (`HrEmployee`) are separate. An employee
  may optionally link to one user account.
- Employee documents use the existing attachment storage outside `public/`.
- Approved library and transportation charges still hand off to finance through their existing
  invoice bridges. HR does not write finance rows.

## Main locations

- `apps/web/lib/hr`: domain services, schemas, constants, page authorization, and report helpers.
- `apps/web/app/api/v1/admin/hr`: administrative HR API.
- `apps/web/app/api/v1/hr`: employee self-service API.
- `apps/web/components/hr`: bilingual admin and self-service components.
- `apps/web/app/[locale]/admin/hr`: administrative pages.
- `apps/web/app/[locale]/hr`: employee portal page.
- `apps/web/prisma/migrations/20261208160000_task_017_hr_management`: schema and permission
  migration.

## Related documentation

- `docs/hr/employee-records-and-lifecycle.md`
- `docs/hr/contracts-and-assignments.md`
- `docs/hr/staff-attendance.md`
- `docs/hr/leave-and-permission-workflows.md`
- `docs/hr/performance-and-training.md`
- `docs/hr/confidentiality-and-permissions.md`
- `docs/hr/payroll-integration-boundary.md`
- `docs/hr/hr-test-results.md`
- `docs/hr/known-limitations.md`
