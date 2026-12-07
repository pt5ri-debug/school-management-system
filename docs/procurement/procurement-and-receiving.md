# Procurement and Receiving Workflow

## Requisitions

1. A branch employee creates a draft requisition with one or more lines.
2. The requester submits it.
3. An authorized reviewer starts review, returns it, rejects it with a reason, or approves it.
4. An approved requisition can be converted into a purchase order. Conversion preserves the requisition and records the link.

Requisition statuses: `DRAFT`, `SUBMITTED`, `UNDER_REVIEW`, `RETURNED`, `APPROVED`, `REJECTED`, `CONVERTED`, `CANCELLED`.

## Supplier quotations

Quotations are optional branch records linked to a requisition and supplier. They preserve line prices, validity, delivery days, payment terms, and additional costs. Selecting a quotation records the authorized decision; it does not automatically create a purchase order.

## Purchase orders

1. Create a draft order from an approved requisition or directly from supplier and item data.
2. Submit it for approval.
3. A different authorized user approves it.
4. Mark it sent to the supplier.
5. Receipts move it to partially or fully received; it can then be closed.

Purchase order statuses: `DRAFT`, `PENDING_APPROVAL`, `APPROVED`, `SENT`, `PARTIALLY_RECEIVED`, `FULLY_RECEIVED`, `CLOSED`, `CANCELLED`.

## Goods receipts

- A receipt records received, accepted, rejected, and damaged quantities.
- Posting a receipt updates purchase-order received quantities and posts stock in one transaction.
- Partial receipts are controlled by branch settings.
- Excess receipts require an explicit exception approval when the branch policy enables it.
- Posting is idempotent through a status lock; a second post returns a conflict instead of double-posting stock.
