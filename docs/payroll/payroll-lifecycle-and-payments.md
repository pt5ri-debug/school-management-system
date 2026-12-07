# Payroll Lifecycle and Payment Preparation

## Period lifecycle

```text
DRAFT -> UNDER_REVIEW -> APPROVED -> FINALIZED -> PAYMENT_IN_PROGRESS -> PAID
   |          |              |            |
   +----------+--------------+------------+--> CANCELLED / RETURNED
```

Transitions are explicit. The service rejects an action that is not valid for the current status.

- `GENERATE` recalculates eligible employees and creates payroll entries.
- `SUBMIT` moves a draft or returned period to review.
- `APPROVE` requires `payroll.approve`. When `requireSeparateApprover` is enabled, the submitter
  cannot approve the same period.
- `FINALIZE` creates one immutable payslip per finalized entry and records generation events.
- `RETURN` returns a period for correction with a required reason.
- `REOPEN` is available only when the branch policy allows it. It supersedes the prior calculation
  entries and payslips, increments the calculation version, and returns the period to `RETURNED`.
- `CANCEL` cancels a draft, returned, or under-review period with a reason.

Every period transition writes a period event and an audit row. Finalization is transactional: a
failure rolls back the period status, entries, payslips, and events together.

## Payslips

Payslips are immutable source snapshots. A reprint increments `reprintCount`, writes a
`REPRINTED` event, and does not alter the amounts. A cancellation writes a `CANCELLED` event and
preserves the snapshot. A reopen supersedes prior payslips instead of deleting them.

## Payment preparation

`payroll.payment.initiate` creates a payment batch for a finalized period. The batch records the
payment method, payment date, total, currency, exchange-rate snapshot, and one payment row per
employee. The period moves to `PAYMENT_IN_PROGRESS`.

This is preparation only:

- it does not mark employees as paid;
- it does not write an invoice, payment, receipt, or journal row in the finance module;
- it does not confirm a bank transfer;
- cancelling a batch returns the period to `FINALIZED` and preserves the cancelled batch.

Payment confirmation, finance ledger posting, and bank integration require a separately approved
task. Any future payroll posting must call the existing finance services rather than writing
finance rows directly.

## Employee self-service

`/[locale]/payroll` and `/api/v1/payroll/me` expose only the authenticated employee's own salary,
payslips, and payment references. The service resolves the employee from the authenticated user; a
client-supplied employee identifier is never accepted. Attempts to read another employee's payslip
return `404`.
