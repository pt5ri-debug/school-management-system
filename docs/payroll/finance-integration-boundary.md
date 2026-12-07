# Payroll and Finance Integration Boundary

## What Task 018 does

- Records confidential salary assignments and payroll calculations.
- Finalizes payroll into immutable payslips.
- Prepares payment batches with employee payment rows and an exchange-rate snapshot.
- Exposes payroll totals and payment status through payroll reports.

## What Task 018 does not do

- It does not create finance invoices, payments, receipts, journal entries, or ledger rows.
- It does not confirm that an employee was paid.
- It does not calculate tax, social insurance, end-of-service benefits, or legal deductions.
- It does not generate bank files or connect to a bank.
- It does not maintain a second currency or exchange-rate mechanism.

`PayrollPaymentBatch` and `PayrollPayment` are payroll-preparation records. Their `INITIATED`
status means the amounts are ready for an external payment step; it is not a payment confirmation.

## Future payroll posting

A separately approved task may connect finalized payroll to the existing finance module. That task
must:

1. Use the existing finance service boundary and currency/exchange-rate rules.
2. Create finance rows through the finance service, never by writing tables directly from payroll.
3. Keep payroll and finance identifiers linked for reconciliation.
4. Define the accounting date, expense account, payable account, and reversal policy with the
   school.
5. Record an idempotency key so retries cannot duplicate a payment or journal entry.
6. Add tests for duplicate posting, rollback, exchange-rate snapshots, and cross-branch isolation.

Until that task is approved, finance reports and payroll reports remain separate.

## Data ownership

Payroll owns salary, calculation, payslip, and payment-preparation data. Finance owns invoices,
payments, receipts, cashier sessions, exchange-rate snapshots used by finance transactions, and
accounting entries. No module may silently write the other module's tables.
