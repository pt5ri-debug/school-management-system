# Finance Workflows

## Setup order

1. Configure currencies and the organization base currency.
2. Open **Finance → Settings**, choose the branch currency, document prefixes, and approval switches.
3. Create fee categories, fee items, and payment methods.
4. Create fee structures for an academic year. A structure may target a stage, grade, section, or
   student category.
5. Assign a structure to a student, with an optional custom amount and reason.

## Invoice lifecycle

`DRAFT → ISSUED → PARTIALLY_PAID → PAID`

- `DRAFT` invoices may be edited or cancelled.
- `ISSUED` invoices are payable and printable.
- `PARTIALLY_PAID` means confirmed allocations are below the total.
- `PAID` means confirmed allocations plus applied adjustments equal the total.
- `CANCELLED` and `OVERDUE` are terminal or time-derived states and are never deleted.
- A duplicate invoice for the same student, academic year, and billing period key is skipped.

## Payment lifecycle

1. Select branch, student, payment date, method, currency, and amount.
2. Optionally allocate part or all of the amount to one or more unpaid invoices.
3. Unallocated amounts are advances only when the branch enables advance payments.
4. The service creates an idempotent payment, receipt number, allocation rows, and audit events.
5. Reversal marks the payment `REVERSED`, restores invoice balances, and preserves all original
   rows.

## Discount lifecycle

`REQUESTED → APPROVED → APPLIED` or `REQUESTED → REJECTED`

- Fixed discounts use `amountMinor`; percentage discounts use basis points.
- If branch approval is disabled, the request is auto-approved.
- Applying a discount writes an invoice adjustment and recalculates the invoice.

## Refund lifecycle

`REQUESTED → APPROVED → EXECUTED` or `REQUESTED → REJECTED`

- A refund must reference a payment or an invoice; both are checked for available refundable value.
- Refund currency must match the referenced payment or invoice.
- Execution writes a negative invoice adjustment when an invoice is referenced and records an audit
  event.
- Rejected and cancelled refunds do not consume refundable value.

## Adjustment lifecycle

`REQUESTED → APPROVED → APPLIED` or `REQUESTED → REJECTED`

- Credit notes reduce the invoice balance; debit notes increase it.
- Discount and refund adjustments are linked to their source records.
- Applying an adjustment recalculates the invoice and cannot push paid plus adjustments above the
  total.

## Cashier lifecycle

`OPEN → CLOSED → REVIEWED`

- Opening records branch, currency, cashier, and opening balance.
- Closing records counted cash, expected cash, and the difference.
- Review is a separate control step and does not change the counted amount.

## Reports and documents

- Reports: outstanding fees, collections, aging, discounts, refunds, cashier summary, and student
  statement.
- Exports: CSV with the same filters and authorization as the screen.
- Print: invoice, payment receipt, student statement, refund document, and credit note.
- Reprints use stored amounts and stored exchange-rate snapshots.
