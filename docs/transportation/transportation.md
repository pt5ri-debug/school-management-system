# Transportation and bus management (Task 016)

Transportation is a branch-scoped operational module. It does not replace finance, enrollment,
student affairs, or attendance. It stores transport operations and hands approved charges to the
finance module as invoices.

## Scope

Implemented:

- branch/academic-year transportation settings;
- vehicles, documents, status history, and maintenance;
- drivers and supervisors with time-bounded vehicle assignments;
- routes, ordered stops, and immutable trip stop snapshots;
- student subscriptions, approvals, suspensions, cancellations, and history;
- trip planning, roster snapshots, movement events, and reconciliation;
- incidents, escalation, investigation, and resolution;
- fee rules, charges, and finance invoice handoff;
- bilingual admin UI, linked-student read-only UI, CSV reports, and permission-checked APIs.

Not implemented: live GPS, driver mobile apps, parent push notifications, route optimisation,
barcode/RFID boarding, external messaging, or offline synchronization.

## Tenancy and authorization

Every operational row carries `organization_id` and `branch_id`. Services resolve the authenticated
`AuthContext`, call `requireBranch`, and never trust a client-provided organization scope.
Cross-organization identifiers return 404; inaccessible branches return 403.

Permissions are branch-scoped through the existing role and `UserBranchAccess` model:

- `transportation.dashboard.view`
- `transportation.settings.manage`
- `transportation.vehicles.view` / `manage`
- `transportation.staff.view` / `manage`
- `transportation.routes.view` / `manage`
- `transportation.subscriptions.view` / `manage` / `approve`
- `transportation.trips.view` / `manage`
- `transportation.movements.record`
- `transportation.incidents.view` / `manage` / `review`
- `transportation.maintenance.view` / `manage`
- `transportation.finance.manage`
- `transportation.reports.view` / `export`
- `transportation.portal.view`

Administrators with `allBranches` can cross branches; other users need explicit branch access.
Portal access is limited to students linked to the authenticated guardian/student account.

## Operational flow

1. Configure transportation settings for a branch and academic year.
2. Register vehicles, drivers, supervisors, and vehicle assignments.
3. Create routes and ordered stops.
4. Create and approve student subscriptions. Capacity is checked against the route's default vehicle
   or the vehicle selected for the trip.
5. Create a trip for a service date and period. The service copies route stops and the active
   subscription roster into immutable snapshots.
6. Start the trip, record boarding/drop-off/absence/exception movements, and complete it after
   reconciliation when the setting requires it.
7. Report and resolve incidents.
8. Create fee rules and charges. Approval calls the finance service and creates one invoice with an
   exchange-rate snapshot.

## Money and finance

Transportation amounts are integer minor units plus an ISO 4217 currency code. The module never
uses JavaScript floating-point amounts. Approved charges call
`createTransportationChargeInvoice`; the transportation module never writes invoice, payment, or
exchange-rate rows directly. Finance owns the exchange-rate snapshot and rounding policy.

## Data safety

- Trip stop and roster snapshots preserve the operational record even after routes or subscriptions
  change.
- Movement events, subscription history, vehicle status history, incident history, and audit events
  are append-only.
- Unique indexes prevent duplicate active subscriptions, duplicate trip rosters, duplicate
  movements, and duplicate finance invoice handoffs.
- The module stores no student health data and no sensitive special-category records.
