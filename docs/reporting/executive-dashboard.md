# Executive Dashboard

The dashboard is assembled by `getExecutiveDashboard` from live source records. It requires
`reporting.dashboard.view`. Each card is additionally filtered by its category permission, so a
user with only academic reporting permission never receives finance, payroll, or confidential HR
cards.

## Cards

Academic and enrollment cards are available to academic reporting users. Attendance and published
examination cards require `reporting.academic.view`. Finance cards require
`reporting.finance.view`. Payroll cards require `reporting.payroll.view`. HR cards require
`reporting.hr.view`. Operations cards require the corresponding procurement, inventory, assets,
maintenance, library, transportation, or communications permission.

## Breakdowns

The dashboard returns student counts by branch, stage, and grade; attendance by status; and active
employees by branch when the user has the relevant permission. Breakdowns are computed from the
same branch scope as the cards.

## Financial interpretation

- `finance.invoiced` is the billed base-currency total for issued invoices.
- `finance.collected` is confirmed payment base amounts in the selected range.
- `finance.outstanding` is the open invoice balance, not a cash balance.
- `finance.refunds` is executed refunds in the selected range.
- Payroll approved amounts are not paid amounts. `payroll.paid` counts only payroll periods marked
  `PAID`.

## Preferences

A user may store visible KPI keys, widget order, a default branch, and a default range. Preferences
are organization-and-user scoped. A saved default branch is revalidated against current branch
access on every save and never grants access.
