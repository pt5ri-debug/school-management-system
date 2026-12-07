# Inventory and Stock Control

## Catalog and warehouses

- Categories and units are organization-wide.
- Items are organization-wide; stock is branch and warehouse owned.
- Warehouses and storage locations are branch records.
- A responsible employee must belong to the same organization and branch.

## Stock ledger

`inventory_stocks` holds the current on-hand quantity, reserved quantity, average cost, and total value. `inventory_movements` is the append-only movement history. Movements are written for receipts, issues, transfers, adjustments, stocktaking, write-offs, and disposals.

## Weighted average valuation

- Incoming stock increases quantity and total value by `quantity × unit cost`.
- Outgoing stock reduces value proportionally to the current average cost.
- Average cost is recomputed after each movement and rounded to integer minor units.
- Valuation values are only returned when the caller has `inventory.valuation.view`.

## Internal issues

1. A department or employee requests stock from a warehouse.
2. Approval reserves the approved quantity.
3. Issue posts the stock out and releases the reservation.
4. The receiving employee acknowledges receipt.
5. Cancellation before issue releases the reservation.

## Transfers

Transfers move stock between warehouses. Approval reserves stock at the source; dispatch posts stock out; receive posts stock in at the destination and records any discrepancy; close completes the record.

## Adjustments

Adjustments support increase, decrease, write-off, disposal, return, and supplier return. They require a reason and a separate approver. Posting writes the stock change and movement in one transaction.

## Stocktaking

A count session snapshots expected quantities. Counted quantities are recorded with a discrepancy reason. Submission, approval, and posting are separate steps. Posting creates adjustment movements for variances and cannot be posted twice.
