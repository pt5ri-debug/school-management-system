# Facilities Security and Permissions

## Authorization

All API routes require an authenticated session. The catch-all route uses `requireAnyPermission` with the facilities admin permission list, then each service asserts the specific permission. Unsafe cookie-authenticated calls require same-origin and CSRF checks.

Every read and write resolves the organization from `AuthContext` and calls `requireBranch`. Cross-organization identifiers return 404; unauthorized branches return 403.

## Permission groups

- `facilities.dashboard.view`
- `facilities.view`
- `facilities.manage`
- `facilities.restrictions.view`
- `facilities.restrictions.record`
- `facilities.restrictions.clear`
- `facilities.availability.manage`
- `maintenance.requests.view`
- `maintenance.requests.create`
- `maintenance.requests.review`
- `maintenance.requests.approve`
- `maintenance.work_orders.view`
- `maintenance.work_orders.manage`
- `maintenance.work_orders.assign`
- `maintenance.work_orders.complete`
- `maintenance.work_orders.verify`
- `maintenance.work_orders.close`
- `maintenance.work_orders.reopen`
- `maintenance.preventive.manage`
- `maintenance.inspections.view`
- `maintenance.inspections.perform`
- `maintenance.materials.request`
- `maintenance.contractors.manage`
- `maintenance.contracts.manage`
- `maintenance.costs.view`
- `maintenance.costs.manage`
- `maintenance.teams.manage`
- `maintenance.reports.view`
- `maintenance.reports.export`
- `maintenance.settings.manage`
- `maintenance.attachments.view`

The migration grants all 32 permissions to the system `administrator` role. Other roles must be granted explicitly.

## Confidentiality

Costs, contractor evidence, and attachments are not included in general facility directory reports. Attachment access checks organization and optional branch scope before serving a file. Files remain outside the public web root under `UPLOAD_DIR`.

## Audit

Facility creation/update, restrictions, availability, requests, work orders, costs, inspections, contracts, preventive plans, documents, and exports write audit events. Audit rows are append-only and do not contain passwords or session tokens.
