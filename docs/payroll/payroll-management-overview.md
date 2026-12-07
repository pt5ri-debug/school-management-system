# Payroll Management Overview

Task 018 adds a branch-scoped payroll and employee-compensation module to the local-first school
system. It reuses the existing organization, branch, user, role, permission, audit, attachment, HR,
finance, currency, and SQLite infrastructure. It does not create a second authentication system, a
separate ledger, or an independent currency mechanism.

## Scope

Implemented:

- Payroll settings per organization and branch: currency, frequency, numbering prefixes, working
  days and hours, cutoff day, rounding, unpaid-leave and absence deduction policy, late and early
  departure policy, overtime policy, separation of duties, and reopen policy.
- Reusable payroll components and salary structures.
- Confidential, versioned employee salary assignments with history and suspend, resume, and end
  actions.
- Monthly payroll periods with calculation, review, approval, finalization, reopening, and
  cancellation.
- Payroll calculation from salary, attendance, approved unpaid leave, and approved adjustments.
- Adjustments for overtime, bonuses, incentives, temporary allowances, retroactive pay,
  corrections, deductions, and penalties.
- Immutable payslip snapshots with reprint, cancel, and supersede events.
- Payment-preparation batches that prepare employee amounts for external payment.
- Payroll reports, CSV export, and a read-only employee self-service view.
- Audit events for configuration, salary, period, adjustment, payslip, payment, access, and export
  actions.

Deferred:

- Payment confirmation and posting to the finance ledger.
- Accounting entries, tax, social insurance, end-of-service benefits, and payroll advances.
- Bank-file generation and direct bank integration.
- Legal payroll policy, jurisdiction-specific contract text, and official salary certificates.
- Cloud payroll services and external attendance devices.

## Architecture

- `apps/web/lib/payroll`: constants, schemas, settings, salary, calculation, periods, adjustments,
  payslips, payments, reports, portal, page authorization, and HTTP helpers.
- `apps/web/components/payroll`: bilingual admin shell, panels, UI helpers, and employee portal.
- `apps/web/app/[locale]/admin/payroll`: payroll administration page.
- `apps/web/app/[locale]/payroll`: employee self-service page.
- `apps/web/app/api/v1/admin/payroll`: authenticated administration API.
- `apps/web/app/api/v1/payroll/me`: authenticated self-service API.
- `apps/web/prisma/migrations/20261208180000_task_018_payroll_management`: schema, indexes,
  triggers, and permissions.

## Data boundaries

Every payroll row belongs to exactly one organization. Branch-scoped rows also carry `branch_id`.
The service layer resolves branch access from the authenticated session through
`accessibleBranchIds` or `assertBranchAccess`; client-supplied organization or branch identifiers
are never treated as authorization.

Salary, payslip, payment, and report data are confidential. They require dedicated permissions and
are never included in ordinary HR employee directories or general reports.

## Money and currency

Payroll amounts use integer minor units. Currency precision comes from the organization currency
configuration. Calculation stores an exchange-rate snapshot on each payroll entry when the payroll
currency differs from the organization base currency. Rounding is controlled by the branch payroll
setting and is applied deterministically.

## Deployment

The module is compatible with the Windows 11 local application host and private school LAN. It
requires no cloud service. It assumes one application instance for writes and SQLite WAL for
concurrent readers with short serialized writes.
