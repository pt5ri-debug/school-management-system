# Facilities and Maintenance Management Overview

Task 020 adds facilities, maintenance, inspections, and work orders to the existing local-first school system. It uses the established organization and branch tenancy model, authentication, RBAC, audit log, attachments, procurement suppliers, inventory, HR employees, and finance currency configuration.

## Scope

- Facility types, facility registry, components, and availability states.
- Maintenance categories, priorities, branch settings, and maintenance teams.
- Maintenance requests and work orders with explicit transitions and history.
- Preventive maintenance plans and due occurrences.
- Safety and general inspections with checklist templates.
- Contractor services, maintenance contracts, and warranty expiry visibility.
- Maintenance costs in integer minor units with the configured currency.
- Spare-part requests through the existing procurement stock issue service.
- Reports and CSV exports gated by permissions.

## Non-scope

- Accounting ledgers, payroll, depreciation, or fixed-asset capitalization.
- Automatic breakdown prediction, IoT sensors, GPS tracking, or cloud services.
- Legally binding contract language or jurisdiction-specific compliance.
- Any new external infrastructure. The module runs on the same Windows-hosted Next.js process and local SQLite database.

## Local deployment

The module works through the existing `apps/web` server and `SchoolData/database/school.db`. Apply the migration with:

```bash
npm run backup
npm run db:setup
```

The migration is `20261208200000_task_020_facilities_maintenance`. Do not use `prisma migrate reset` on school data.

## Main code

- `apps/web/lib/facilities`: settings, registry, restrictions, requests, work orders, preventive maintenance, inspections, contracts, reports, documents, schemas.
- `apps/web/app/[locale]/admin/facilities`: admin UI and tab routes.
- `apps/web/app/[locale]/admin/maintenance`: compatibility routes for maintenance operations.
- `apps/web/app/api/v1/admin/facilities/[...path]/route.ts`: protected JSON API.
- `packages/i18n/src/dictionaries/facilities.ts`: Arabic and English labels.

## Related modules

Facility records can reference a classroom, HR department, responsible employee, and fixed asset. Spare-part requests go through procurement. Costs use the organization currency table and integer minor units. Supplier records are shared with procurement.
