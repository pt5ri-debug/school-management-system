# Operational health

## Health components

The health snapshot checks:

| Component        | Evidence                                                                          |
| ---------------- | --------------------------------------------------------------------------------- |
| Application      | Process availability, readiness, version, phase, and uptime                       |
| Database         | SQLite ping, version, journal mode, size, schema migration, page statistics       |
| Document storage | Upload directory availability, document count, size, disk free percentage         |
| Backup           | Destination availability, latest manifest, age, last success/failure/verification |
| Host             | CPU, memory, disk free percentage, process memory, load average where supported   |
| Audit            | Integrity state until an explicit integrity check is run                          |

Overall status is `MAINTENANCE` when maintenance mode is active. Otherwise it is the worst component
status. `UNKNOWN` is used when a platform or check cannot provide evidence.

## Thresholds

Thresholds are stored per organization in `monitoring_configurations` and are editable at
`/admin/monitoring/settings` by users with `monitoring.config.manage`:

- CPU warning and critical percentages.
- Memory warning and critical percentages.
- Low-disk warning and critical percentages.
- Slow-operation threshold in milliseconds.
- Refresh interval.
- Error and audit retention policy values.
- Alert cooldown value.

Defaults are conservative and are not legal or hardware guarantees. Administrators should tune them
for the school laptop.

## Endpoints

- `GET /api/health` remains a minimal liveness response.
- `GET /api/health/ready` requires authentication and `monitoring.health.view`. It is not exposed
  anonymously, including on loopback, because the request host can be spoofed.
- `GET /api/v1/admin/monitoring/health` returns the full snapshot.
- `POST /api/v1/admin/monitoring/health/check` records an application health-check run.
- `GET /api/v1/admin/monitoring/dashboard` combines health, alerts, recent errors, recent security
  events, and recent audit events. Sections the caller cannot view are omitted.

## Performance

`performance_metrics` stores aggregate measurements only: metric name, operation label, count,
average, maximum, error count, slow count, and a one-minute window. Request bodies, response bodies,
student data, employee data, and document content are never stored.

The recording service and aggregation endpoint are implemented and tested. Automatic request-duration
capture is not yet applied to every existing route handler; see `known-limitations.md`.

## Host metrics on Windows

CPU, memory, and disk values use Node.js operating-system APIs. They must be verified on the target
Windows 11 laptop. If a metric is unavailable, the UI shows `UNKNOWN` rather than inventing a value.
