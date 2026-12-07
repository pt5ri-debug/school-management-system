# Financial Management (Task 014)

> Scope: local, single-organization school finance operations. This is not a general ledger,
> payroll, tax, or statutory accounting product.

## Implemented scope

- Fee categories, fee items, and payment methods.
- Fee structures by branch, academic year, optional stage/grade/section/student category, and fee
  item, with installment generation.
- Student fee assignments with an auditable custom amount.
- Invoices with draft, issue, cancel, and print states.
- Payments with idempotency keys, invoice allocations, advances when enabled, receipts, and
  reversal. Reversal preserves the original payment and allocations.
- Discounts with request, approve, reject, and invoice application.
- Refunds with request, approve, reject, execute, and document printing.
- Invoice adjustments (credit note, debit note, discount, refund) with request, approve, apply.
- Cashier sessions with opening balance, expected cash, counted cash, difference, close, and review.
- Finance reports, CSV export, and printable invoice/receipt/statement/refund/credit-note views.
- Parent and student portal views scoped to linked students with `finance.portal.view`.

## Explicitly not implemented

- Chart of accounts, journals, ledgers, trial balance, tax, payroll, or statutory reports.
- Cross-currency settlement between a payment and an invoice. A payment allocation must use the
  invoice currency; foreign-currency transactions still store an immutable exchange-rate snapshot.
- Automatic exchange-rate feeds. Rates are entered and snapshotted by the application.
- Online payment gateways, card processing, bank reconciliation, or cheque clearing.
- Offline-first operation or cloud/local synchronization.

## Money representation

- All monetary amounts are integers in **minor units** (for example, cents). Floating-point values
  are not used for storage or arithmetic.
- `Currency.minorUnits` and optional `OrganizationCurrency.precisionOverride` define display and
  rounding precision.
- The organization has one base currency (`Organization.baseCurrencyCode`). Each transaction stores
  both its transaction-currency amount and its converted base-currency amount.
- `ExchangeRate` rows are historical snapshots. Financial documents store
  `exchangeRateSnapshotId`, `exchangeRate`, and `baseCurrencyCode` so later rate changes cannot alter
  historical values.
- Rounding uses the organization policy (`HALF_UP`, `HALF_EVEN`, `DOWN`, or `UP`) and is applied
  once at the conversion boundary. Installments are split with deterministic remainder allocation.

## Status and immutability rules

- Financial records are append-only in normal operation. SQLite triggers reject physical deletes
  and mutations of posted amounts on invoices, payments, payment allocations, refunds,
  adjustments, and cashier sessions.
- Corrections use cancellation, reversal, or adjustment workflows. The original row and its audit
  trail remain available.
- Invoice status is derived from paid, adjusted, and total amounts. The database checks the
  accounting identity `balance = total - adjustment - paid` and rejects over-allocation.
- Idempotency keys prevent duplicate payment creation during retries.

## Access and tenant isolation

- Every finance table carries `organization_id`; branch-owned rows also carry `branch_id` with
  composite foreign keys to the branch.
- Every service call resolves the actor's accessible branches and rejects cross-organization or
  cross-branch identifiers.
- A user with branch access to Branch A cannot read or mutate Branch B invoices, payments,
  discounts, refunds, cashier sessions, or student accounts.
- Portal access additionally requires a guardian/student link and the `finance.portal.view`
  permission. Portal responses are read-only.

## Security notes

- No card data, bank credentials, student health data, or national identifiers are stored.
- Finance audit events record the actor, organization, branch, entity, action, and status
  transition. Amounts and free-text notes are not copied into audit metadata.
- CSV exports are generated only after the same permission and branch checks as screen views.
- Printed documents are reprints of stored records; they do not recalculate historical rates.
- Secrets belong in environment variables. The finance module adds no secrets and no external
  network calls.

## Known limitations

- Fee structures are annual structures; there is no timetable, scholarship policy engine, or
  jurisdiction-specific fee rule.
- Tax treatment, accounting policy, refund policy, and discount approval policy must be approved by
  the school. The application only provides configurable approval switches.
- Reports are operational summaries, not audited financial statements.
- The current deployment remains a local Windows/LAN profile. Cloud and local deployments are
  separate profiles; no synchronization is implemented.
