# Fixed Assets

## Asset register

Each asset records branch, asset number, bilingual names, category, manufacturer, model, serial number, acquisition date, acquisition cost in minor units, currency, supplier, purchase order, warehouse, location, department, custodian, condition, operational status, warranty dates, and notes.

Asset categories are organization-wide. Assets are branch-owned.

## Custody and assignments

Assignments are append-only records with previous and new custodian, location, department, effective date, assignment type, reason, and actor. Supported types include assign, transfer, return, temporary custody, loss, and damage. The asset's current custody fields are updated in the same transaction.

## Maintenance

Maintenance records capture type, status, request date, work performed, provider, cost, currency, start and completion dates, next service date, warranty claim, and notes. The module does not schedule preventive maintenance automatically; it records and reports it.

## Audits

An audit session snapshots expected status and location for selected assets. Counted lines record presence, actual status, actual location, variance, and notes. Approval requires a separate user.

## Disposal

A disposal request requires a reason, date, and method. Approval and completion are separate steps. Completion marks the asset disposed and clears custody. No general-ledger entry is created.

## Deferred

Depreciation schedules, revaluation, impairment accounting, insurance policies, and accounting disposal gains/losses are deferred to a separately approved finance/asset task.
