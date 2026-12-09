# Operational alerts and maintenance mode

## Alerts

Operational alerts are organization-scoped and may optionally be branch-scoped. Each alert has a
category, severity, component, bilingual title and description, deduplication key, occurrence count,
first-seen and last-seen timestamps, and a lifecycle status.

Statuses:

`OPEN` → `ACKNOWLEDGED` → `IN_PROGRESS` → `RESOLVED` → `CLOSED`

Allowed transitions are explicit. Resolving requires a non-empty resolution note. Closing is only
allowed after resolution. Invalid transitions return HTTP 409.

The health dashboard raises or updates alerts for:

- Unhealthy or unknown health components.
- Repeated failed authentication attempts in a 15-minute window.
- Excessive application errors in a 15-minute window.

An active alert with the same deduplication key is updated instead of duplicated. Severity is
upgraded when the new severity is higher. Alert generation failures never break a health check.

Branch users can only list or manage alerts in their branches. Organization-wide alert management
requires `allBranches`.

## Maintenance mode

Maintenance mode is organization-scoped and stored in `maintenance_windows`. Only users with
`monitoring.maintenance.manage` and `allBranches` can enable or disable it.

Enabling requires a reason. An optional expected end must be in the future. Only one active window
is allowed per organization. Disabling records the actor, timestamp, and optional end note.

When maintenance mode is active, the shared authorization helper rejects new unsafe requests with
HTTP 503 and `maintenance_mode`. Exempt paths are:

- `/api/v1/auth`
- `/api/v1/admin/monitoring`
- `/api/health`
- `/api/v1/status`

This keeps sign-out, session handling, monitoring, and local health checks available while business
transactions are paused. The check is cached for five seconds to avoid a database read on every
request. The admin layout also displays a bilingual maintenance banner.

Maintenance mode is not a backup, migration, or restore procedure. It does not stop the Node.js
process or prevent direct database administration.
