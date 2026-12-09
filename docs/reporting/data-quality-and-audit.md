# Data Quality and Reporting Audit

## Data-quality checks

`getDataQualityReport` is read-only. It reports:

- Active students with no phone and no email.
- Active students with no active enrollment.
- Students with more than one active enrollment in the same academic year.
- Examination marks still marked `NOT_ENTERED`.
- Invoices with a negative balance.
- Inventory balances below zero.
- Completed work orders without an actual completion date.

Each finding includes a severity, count, and bounded sample rows. The module never changes the
source record. Correct the issue in the owning module.

## Audit events

Reporting writes append-only `AuditLog` rows for:

- report viewed and custom report run;
- definition created or updated;
- report exported and downloaded;
- schedule created, updated, or dispatched;
- dashboard preference updated;
- data-quality report viewed.

Audit rows include the organization, optional branch, actor, timestamp, entity type, entity id, and
a small details object. Audit details never include passwords, session tokens, full student
records, or exported file contents.

## Run history

Every export has a `reporting_runs` row. It records success or failure, row count, format, scope,
and the generated file name. The storage path is retained server-side but is never returned by the
API.
