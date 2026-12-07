# Procurement, Inventory, and Fixed Assets Overview

Task 019 adds a local-first procurement and inventory module to the existing school management system. It reuses the accepted Next.js App Router, Prisma 7, SQLite, authentication, RBAC, branch isolation, audit, and secure attachment infrastructure.

## Scope

- Branch procurement settings, numbering, approval policy, and valuation policy.
- Organization-wide supplier, item category, item unit, and item catalog records.
- Branch warehouses and storage locations.
- Purchase requisitions, supplier quotations, purchase orders, goods receipts, and stock posting.
- Internal stock issues, warehouse transfers, adjustments, and stocktaking.
- Fixed asset categories, asset register, custody assignments, maintenance, audits, and disposal.
- Operational reports and CSV export.

## Explicit boundaries

- No separate accounting ledger, payment processing, tax engine, or payroll integration is added.
- No supplier portal, cloud service, barcode hardware, or offline synchronization is added.
- Approved procurement charges are not posted to finance in this task. A future finance bridge must call the existing finance invoice service and preserve exchange-rate snapshots.
- Asset depreciation, revaluation, and general-ledger posting are deferred.
- Quotation comparison is implemented as a read model; it does not automatically award a supplier.

## Local deployment

The module remains compatible with a Windows 11 host, private school LAN, local SQLite database, and local attachments. It does not introduce Docker, PostgreSQL, a separate API server, or any cloud dependency.
