# Payroll Confidentiality and Permissions

## Permission groups

| Permission                    | Purpose                                                        |
| ----------------------------- | -------------------------------------------------------------- |
| `payroll.dashboard.view`      | View branch payroll totals and workflow status.                |
| `payroll.settings.manage`     | Configure payroll policy.                                      |
| `payroll.structure.manage`    | Manage payroll components and salary structures.               |
| `payroll.salary.view`         | View confidential employee salary assignments.                 |
| `payroll.salary.modify`       | Assign, revise, suspend, resume, and end salary assignments.   |
| `payroll.process`             | Create periods and calculate payroll.                          |
| `payroll.review`              | Review calculated entries and exceptions.                      |
| `payroll.approve`             | Approve or return payroll periods.                             |
| `payroll.finalize`            | Finalize approved payroll and generate payslips.               |
| `payroll.reopen`              | Reopen finalized payroll with a reason.                        |
| `payroll.adjustment.manage`   | Create, submit, and cancel payroll adjustments.                |
| `payroll.adjustment.approve`  | Approve or reject payroll adjustments.                         |
| `payroll.payslip.view`        | View authorized payslips.                                      |
| `payroll.payslip.generate`    | Reprint, cancel, and supersede payslips.                       |
| `payroll.payment.initiate`    | Prepare payment batches.                                       |
| `payroll.report.view`         | View confidential payroll reports.                             |
| `payroll.report.export`       | Export confidential payroll reports to CSV.                    |
| `payroll.self.view`           | View own payslips and payment references.                      |
| `payroll.advance.manage`      | Reserved for an approved advances integration; not implemented. |

## Deny-by-default rules

- Every API route calls `requireAuth`, `requirePermission`, or `requireAnyPermission`.
- Unsafe cookie-authenticated requests call `assertSameOrigin` and `assertCsrf`.
- Organization and branch access is resolved from the authenticated session, never from the request
  body or query string.
- A cross-organization identifier returns `404`. An unauthorized branch returns `403`.
- Payroll reports and exports require both report view and, for CSV, export permission.
- Salary, payslip, payment, and report data are not included in general HR employee directories.

## Confidential fields

The following fields are treated as confidential payroll data:

- basic salary and component amounts;
- salary assignment history;
- payroll entry gross, deductions, and net amounts;
- adjustment amounts and reasons;
- payslip amounts and snapshots;
- payment batch amounts;
- payroll report rows and CSV exports.

Access is resource-level for employees and branch-level for administrators. Ordinary teachers and
staff receive only `payroll.self.view`.

## Audit events

The module records actor, organization, branch, action, entity type, entity identifier, timestamp,
and sanitized details for:

- settings and structure changes;
- salary assignment, revision, suspension, resume, and end;
- period creation, calculation, submit, return, approve, finalize, reopen, and cancel;
- adjustment create, approve, reject, cancel, and apply;
- payslip generate, reprint, cancel, and supersede;
- payment batch initiate and cancel;
- salary, payslip, and report access and export.

Audit rows never store passwords, session tokens, or raw attachment contents.

## File storage

Payslips are database snapshots; the module does not create a separate document store. Any future
payslip PDF or payroll attachment must use the existing `lib/storage.ts` / `lib/attachments.ts`
mechanism, remain outside `public/`, validate MIME type and size, and enforce branch access.
