# Payroll Integration Boundary

Task 017 does not implement payroll, salary payments, accounting entries, tax, deductions, or an
independent employee financial balance.

## What exists

- Employee employment records, contracts, attendance, leave, and performance data.
- Existing finance invoices, payments, discounts, refunds, adjustments, cashier sessions, and
  exchange-rate snapshots in `apps/web/lib/finance`.
- Existing library and transportation charge-to-invoice bridges.

## What is deliberately absent

- No salary or compensation columns.
- No payroll ledger.
- No payment processing from HR.
- No duplicate currency or exchange-rate mechanism.
- No salary certificate content. The request type for salary certificates rejects issuance because
  approved payroll data does not exist.

## Future integration contract

A separately approved payroll task should:

1. Read approved employment contracts, attendance, leave, and overtime from the HR module.
2. Produce payroll calculations in a dedicated payroll module.
3. Hand approved payroll charges to the existing finance module through a service boundary similar
   to `createLibraryChargeInvoice` and `createTransportationChargeInvoice`.
4. Store an immutable exchange-rate snapshot at transaction time.
5. Keep salary data behind dedicated permissions and never expose it to ordinary employees.

No finance row should be written directly from HR.
