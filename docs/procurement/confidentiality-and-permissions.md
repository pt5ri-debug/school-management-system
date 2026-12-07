# Procurement Confidentiality and Permissions

## Permission model

The module uses deny-by-default RBAC. Permission codes are defined in `apps/web/lib/procurement/constants.ts` and seeded by `ensureSecurityPermissions`.

Groups:

- `procurement.dashboard.view`
- `procurement.settings.manage`
- `procurement.supplier.view` / `.manage`
- `procurement.requisition.view` / `.create` / `.approve`
- `procurement.quotation.view` / `.manage` / `.select`
- `procurement.purchase_order.view` / `.create` / `.approve`
- `procurement.receipt.view` / `.post` / `.exception`
- `inventory.item.view` / `.manage`
- `inventory.warehouse.view` / `.manage`
- `inventory.stock.view`
- `inventory.issue.view` / `.create` / `.approve`
- `inventory.transfer.view` / `.manage`
- `inventory.adjustment.view` / `.manage`
- `inventory.stocktake.view` / `.manage` / `.approve`
- `inventory.valuation.view`
- `inventory.report.view` / `.export`
- `assets.view` / `.manage` / `.assign` / `.maintain` / `.audit` / `.dispose`
- `assets.report.view` / `.export`

New permissions are granted to both the legacy `ADMIN` role and the bootstrap `administrator` role by migration SQL.

## Branch isolation

Every service resolves branch access from the authenticated `AuthContext`. Client-provided organization, branch, warehouse, department, employee, supplier, and asset identifiers are never treated as authorization. Cross-organization identifiers return not found; unauthorized branches are rejected.

## Confidential fields

- Stock valuation and average cost require `inventory.valuation.view`.
- Asset acquisition cost is visible in the asset register to users with asset view permission; no salary or payroll data is present in this module.
- Procurement events and shared audit logs record actor, timestamp, action, status changes, and reason.
- Supplier bank details, tax identifiers, and attachments are access-controlled by branch and permission.
- No passwords, session tokens, or payroll data are written to procurement audit details.

## Approvals

Requisition, purchase order, stock issue, adjustment, stocktaking, asset audit, and disposal approvals reject self-approval where the workflow requires separation of duties. Approval and posting are transactional and status-locked to prevent duplicate posting.
