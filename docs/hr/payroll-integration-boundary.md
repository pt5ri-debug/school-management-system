# Payroll Integration Boundary

Task 017 did not implement payroll. Task 018 adds a separate payroll module that reads approved HR
attendance and leave data. Payroll still does not post to the finance ledger, confirm payments, or
calculate tax, social insurance, or legal deductions.

## What exists

- Employee employment records, contracts, attendance, leave, and performance data.
- Payroll settings, components, salary structures, versioned salary assignments, payroll periods,
  adjustments, payslips, and payment-preparation batches in `apps/web/lib/payroll`.
- Existing finance invoices, payments, discounts, refunds, adjustments, cashier sessions, and
  exchange-rate snapshots in `apps/web/lib/finance`.
- Existing library and transportation charge-to-invoice bridges.

## What is deliberately absent

- No payroll ledger or accounting entries.
- No payment confirmation from payroll.
- No bank-file generation or direct bank integration.
- No duplicate currency or exchange-rate mechanism.
- No salary certificate content generated from an unapproved payroll or legal policy.

## Integration contract

Task 018 follows these rules:

1. Read approved staff attendance, leave, and overtime from the HR module.
2. Calculate payroll in the dedicated payroll module.
3. Store an immutable exchange-rate snapshot on each payroll entry and payment batch.
4. Keep salary, payslip, payment, and report data behind dedicated permissions.
5. Expose only the authenticated employee's own payroll data through `payroll.self.view`.

A future approved finance-posting task must hand approved payroll totals to the existing finance
module through a service boundary similar to `createLibraryChargeInvoice` and
`createTransportationChargeInvoice`. No finance row may be written directly from payroll.
