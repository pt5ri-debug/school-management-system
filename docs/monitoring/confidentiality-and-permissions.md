# Confidentiality, permissions, and audit evidence

## Permissions

The migration grants all monitoring permissions to the existing `administrator` role code. New
permissions must also be granted to the legacy `ADMIN` role by a later repair migration if that role
exists in a deployment.

| Permission                        | Purpose                               |
| --------------------------------- | ------------------------------------- |
| `monitoring.dashboard.view`       | Dashboard summary                     |
| `monitoring.health.view`          | Health snapshot and readiness details |
| `monitoring.performance.view`     | Aggregate performance metrics         |
| `monitoring.errors.view`          | Sanitized error log                   |
| `monitoring.security.view`        | Security events                       |
| `monitoring.audit.view`           | Audit search                          |
| `monitoring.audit.export`         | Audit export                          |
| `monitoring.database.view`        | Database health                       |
| `monitoring.database.check`       | Database integrity check              |
| `monitoring.storage.view`         | Storage health                        |
| `monitoring.storage.check`        | Storage integrity check               |
| `monitoring.backup.view`          | Backup health                         |
| `monitoring.backup.verify`        | Backup verification                   |
| `monitoring.alerts.view`          | Alert list                            |
| `monitoring.alerts.manage`        | Alert lifecycle                       |
| `monitoring.maintenance.manage`   | Maintenance mode                      |
| `monitoring.diagnostics.generate` | Diagnostic package                    |
| `monitoring.retention.manage`     | Error retention application           |
| `monitoring.config.manage`        | Monitoring configuration              |

Authorization is deny-by-default. The server page checks permissions before rendering; every service
rechecks its permission; the API route also requires at least one monitoring permission.

## Organization and branch isolation

- Organization-wide views require `allBranches`.
- Branch users are limited to their accessible branch ids.
- A cross-organization identifier returns not found.
- A branch outside the caller's access returns forbidden.
- Client-supplied branch ids are never treated as authorization.

## Confidentiality

- Error messages are redacted for passwords, tokens, secrets, API keys, and connection strings.
- Windows and POSIX filesystem paths are replaced with `[path]`.
- Error details accept only scalar values and are length-limited.
- Request bodies, response bodies, student records, employee records, payroll data, and document
  content are not stored in monitoring tables.
- Diagnostic packages contain versions, counts, statuses, thresholds, sanitized recent error
  messages, and limitations. They do not contain personal or financial records.
- Document storage paths and filenames are not exposed in the monitoring UI.
- Exports and diagnostic packages require dedicated permissions and are audited.

## Audit evidence

The module records actor, timestamp, reason, and before/after values where relevant for:

- Maintenance enable/disable.
- Alert acknowledgement and status changes.
- Database and storage checks.
- Backup verification.
- Audit integrity verification.
- Audit export.
- Diagnostic package generation.
- Monitoring configuration changes.
- Error-log retention application.

Passwords, session tokens, request bodies, and document contents are never written to audit details.
