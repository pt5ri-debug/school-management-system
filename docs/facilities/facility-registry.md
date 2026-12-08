# Facility Registry

## Hierarchy

Facilities belong to one organization and one branch. A facility can reference a parent facility, classroom, HR department, responsible employee, and fixed asset. Branch and organization identifiers are always resolved from the authenticated session; client values are checked with `requireBranch`.

## Lifecycle

Active facilities can move through these statuses:

- `AVAILABLE`
- `PARTIALLY_AVAILABLE`
- `TEMPORARILY_UNAVAILABLE`
- `UNDER_MAINTENANCE`
- `RESTRICTED`
- `PERMANENTLY_CLOSED`

Availability changes write a `maintenance_events` row with the actor, timestamp, reason, and before/after state.

## Restrictions and safety blocks

`facility_restrictions` is the safety gate. An active `UNSAFE` restriction prevents direct availability changes to `AVAILABLE`. Clearing a restriction requires the `facilities.restrictions.clear` permission and a written reason.

Restrictions are additive: the facility status becomes `RESTRICTED`, and clearing the last active restriction restores `AVAILABLE` only when no other hard block remains.

## Components

Components can represent building systems, equipment, or assets installed in a facility. They may link to a procurement fixed asset, manufacturer, model, serial number, and warranty dates. Component codes are unique per facility.

## Configuration

`facility_types` and `maintenance_categories` are organization-wide. `maintenance_priorities` and `maintenance_settings` are branch configuration. Default rows are created idempotently the first time HR/facilities settings are read.

Employee numbering, departments, job titles, and employment statuses are not duplicated here. The module reuses Task 017 HR tables.
