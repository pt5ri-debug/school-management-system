# Audit log integrity and review

## Append-only history

`audit_logs` remains protected by the existing database triggers:

- `audit_logs_no_update`
- `audit_logs_no_delete`

Application code does not update or delete established audit rows. Corrections and follow-up
actions are represented by new rows.

## Hash chain

Each new audit event stores:

- `event_hash`: SHA-256 over a canonical serialization of the event.
- `previous_hash`: the `event_hash` of the previous event in the same organization, or `null` for
  the first event.

Canonical fields are organization, branch, actor type, actor id, action, entity type, entity id,
details, severity, category, outcome, correlation id, and creation timestamp. Field order is fixed.

The write is wrapped in a SQLite transaction with bounded busy retry. Writes are also serialized in
the application process, and the event timestamp is advanced by one millisecond when needed so the
chain tip is unambiguous. A test writes 20 concurrent events and verifies every `previous_hash`
pointer.

## Integrity verification

`POST /api/v1/admin/monitoring/audit-log/integrity` scans a bounded audit window and reports:

- total, chained, legacy, verified, and broken rows;
- chain mismatches;
- truncation when the scan limit is reached;
- overall `HEALTHY`, `WARNING`, or `CRITICAL` status.

Verification is read-only. The result is recorded as a health-check run and an audit event.

Limitations:

- Legacy rows created before Task 025 have no hash and are reported separately.
- A local administrator with full filesystem and database access can alter or delete data. The
  chain detects content changes and pointer gaps; it is not remote immutable storage.
- Verification uses a bounded scan window to keep local requests responsive.

## Review and export

- `GET /api/v1/admin/monitoring/audit-log` supports search, action, severity, outcome, branch, and
  date filters with pagination.
- `GET /api/v1/admin/monitoring/security-events` restricts the same view to `auth.*` and
  `security.*` actions.
- `POST /api/v1/admin/monitoring/audit-log/export` requires `monitoring.audit.export`, writes an
  audit event, and returns a JSON attachment with no-store headers.

Branch users only see audit rows in their accessible branches. Organization-wide review requires
`allBranches`.

## Retention

`GET /api/v1/admin/monitoring/audit-log/retention` reports the configured retention policy and the
number of rows older than it. Automatic deletion is intentionally not implemented. Any future
archive or purge procedure requires a separate approved design.
