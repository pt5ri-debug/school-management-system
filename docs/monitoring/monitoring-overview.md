# Monitoring, audit, and operational health overview

Task 025 adds a local monitoring surface to the existing Next.js application. It does not add a
separate monitoring server, cloud agent, external time-series database, or distributed tracing
backend.

## Scope

The module provides:

- Application, database, document-storage, backup, and host health snapshots.
- Append-only audit review with hash-chain integrity verification.
- Sanitized application error capture and retention.
- Security-event review from the existing audit trail.
- Database and document-storage integrity checks.
- Backup monitoring and non-destructive backup verification.
- Operational alerts with an acknowledge/resolve/close lifecycle.
- Organization maintenance mode that blocks new business writes.
- Sanitized local diagnostic packages.
- Aggregate performance measurements recorded through the monitoring service.

## Data model

The additive migration
`apps/web/prisma/migrations/20261212120000_task_025_system_monitoring_audit` adds:

- `monitoring_configurations`
- `application_error_logs`
- `performance_metrics`
- `health_check_runs`
- `operational_alerts`
- `maintenance_windows`
- audit columns `severity`, `category`, `outcome`, `correlation_id`, `event_hash`, and
  `previous_hash` on `audit_logs`
- supporting indexes

Existing tables and rows are preserved. No table is dropped or recreated.

## Application routes

- `/admin/monitoring`
- `/admin/monitoring/health`
- `/admin/monitoring/performance`
- `/admin/monitoring/errors`
- `/admin/monitoring/security-events`
- `/admin/monitoring/audit-log`
- `/admin/monitoring/backups`
- `/admin/monitoring/storage`
- `/admin/monitoring/database`
- `/admin/monitoring/alerts`
- `/admin/monitoring/diagnostics`
- `/admin/monitoring/maintenance`
- `/admin/monitoring/settings`

The server page checks permissions before rendering. The client shell only requests the endpoint for
the selected tab.

## API routes

`/api/v1/admin/monitoring/*` is a thin catch-all route. Every request requires an authenticated
session and at least one monitoring permission. Mutating requests also require same-origin and CSRF
validation.

Representative endpoints:

- `GET dashboard`, `GET health`, `POST health/check`
- `GET performance`
- `GET errors`, `GET errors/summary`, `POST errors/prune`
- `GET security-events`
- `GET audit-log`, `GET audit-log/retention`, `POST audit-log/integrity`, `POST audit-log/export`
- `GET backups`, `POST backups/verify`
- `GET database`, `POST database/integrity-check`
- `GET storage`, `POST storage/integrity-check`
- `GET alerts`, `GET alerts/summary`, `POST alerts/:id/acknowledge`, `POST alerts/:id/status`
- `GET maintenance`, `GET maintenance/history`, `POST maintenance/enable`, `POST maintenance/disable`
- `GET diagnostics`, `POST diagnostics/export`
- `GET configuration`, `POST configuration`

## Local deployment

All checks run inside the existing Node.js process and read local files. Error records are written
to the local database and to `LOG_DIR/application-errors.jsonl`. The module introduces no outbound
network dependency.

## Status

Implementation: PASS. Automated tests: PASS. Windows 11 and physical LAN execution: NOT TESTED in
this environment; see `known-limitations.md`.
