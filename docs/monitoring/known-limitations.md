# Known limitations

## Environment

- Windows 11 and physical LAN execution are NOT TESTED. The code builds and the test suite passes on
  Linux, but the target laptop must be verified.
- Host CPU, memory, disk, and load values depend on Node.js operating-system APIs. Windows behavior
  may differ, and unsupported values are shown as `UNKNOWN`.

## Monitoring coverage

- Automatic request-duration capture is not yet wired into every existing route handler. The
  `performance_metrics` table, recording service, aggregation endpoint, and dashboard are
  implemented and tested, but the dashboard will remain sparse until route-level instrumentation is
  added or the recording service is called by additional modules.
- The module does not provide distributed tracing, APM, external log shipping, paging, SMS, email,
  push notifications, or cloud alerting.
- There is no live push channel. The dashboard is refreshed on demand or by the configured interval.
- Audit integrity verification scans a bounded window. Very large audit tables need a future
  background verification procedure.
- Legacy audit rows created before Task 025 have no hash and are reported separately.
- Error-log retention deletes only expired `application_error_logs`; it does not delete audit rows,
  health-check runs, performance windows, alerts, or maintenance history.
- Audit retention is policy metadata only. Automatic audit deletion is intentionally disabled.
- Backup verification checks the latest backup folder only. It does not test a full restore.
- Storage integrity checks are capped at 5,000 files and never delete inconsistent files.
- Maintenance mode is a database flag checked by shared authorization. It does not stop the process,
  block direct database access, or prevent a local administrator from changing data.
- Alerts are internal only. There is no external notification channel.

## Security boundaries

- The audit hash chain detects content changes and pointer gaps. A local administrator with full
  database and filesystem access can still alter or delete files.
- Plain HTTP on the LAN is not encrypted. Use a trusted private network or an approved HTTPS
  terminator.
- Diagnostic packages are sanitized but should still be handled as operational information and
  exported only by authorized administrators.

## Deferred work

- Route-level performance instrumentation for all existing modules.
- Background audit verification and approved archive procedure.
- External notification integration.
- Windows service installation and unattended monitoring.
- Long-term capacity planning and log rotation beyond the current 5 MB file rotation.
