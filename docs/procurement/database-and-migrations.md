# Procurement Database and Migrations

## Migration

- Migration: `apps/web/prisma/migrations/20261207222731_task_019_procurement_inventory_assets/migration.sql`
- Engine: SQLite through Prisma 7 and `better-sqlite3`.
- The migration creates procurement, inventory, stock, and fixed-asset tables, indexes, foreign keys, and append-only event tables.
- Existing tables are not reset or replaced. Previous task data is preserved.

## Main tables

- Configuration: `procurement_settings`, `suppliers`, `inventory_categories`, `inventory_units`, `inventory_items`, `warehouses`, `warehouse_locations`.
- Purchasing: `purchase_requisitions`, `purchase_requisition_lines`, `supplier_quotations`, `supplier_quotation_lines`, `purchase_orders`, `purchase_order_lines`, `goods_receipts`, `goods_receipt_lines`.
- Stock: `inventory_stocks`, `inventory_movements`, `stock_issues`, `stock_issue_lines`, `stock_transfers`, `stock_transfer_lines`, `stock_adjustments`, `stock_adjustment_lines`, `stock_count_sessions`, `stock_count_lines`.
- Assets: `fixed_asset_categories`, `fixed_assets`, `fixed_asset_assignments`, `fixed_asset_maintenance`, `fixed_asset_audit_sessions`, `fixed_asset_audit_lines`, `fixed_asset_disposals`.
- Audit: `procurement_events`, plus the shared `audit_logs` table through `recordAuditEvent`.

## Integrity rules

- Tenant rows carry `organization_id`; branch-owned rows also carry `branch_id`.
- Unique indexes prevent duplicate supplier, item, warehouse, requisition, order, receipt, issue, transfer, adjustment, count, asset, and disposal numbers within an organization.
- Stock rows are unique by organization, warehouse, and item.
- Line rows are unique by parent and item where the business rule requires it.
- Append-only history is used for movements, assignments, status events, maintenance, audits, and disposals.
- Foreign keys use restrictive deletes for master data and cascade deletes only for draft parent-child line records.

## Money

All monetary values are stored as integer minor units with an ISO 4217 currency code. Exchange-rate snapshots and finance posting remain the responsibility of the finance module.
