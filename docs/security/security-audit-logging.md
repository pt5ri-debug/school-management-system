# Security Audit Logging

## Records

Task 007 uses two complementary records:

1. `AuditLog` — organization-scoped, append-only administrative and security events. It has an
   optional branch, actor type, actor ID, action, entity, and JSON details.
2. `LoginAttempt` — append-only authentication log. It records normalized email, optional
   organization/user IDs, IP address, user agent, success, and a failure reason.

Both tables reject `UPDATE` and `DELETE` through SQLite triggers. Corrections must be represented by
new rows.

## Events

Implemented audit actions include:

- `auth.login_succeeded`
- `auth.login_failed`
- `auth.logout`
- `auth.password_changed`
- `auth.password_reset_requested`
- `auth.password_reset_completed`
- `security.bootstrap`
- `security.user_created`
- `security.user_updated`
- `security.user_activated`
- `security.user_deactivated`
- `security.roles_changed`
- `security.branch_access_changed`
- `security.role_created`
- `security.role_updated`
- `security.session_revoked`
- `security.sessions_revoked`
- `attachment.created` (existing Phase 0 event, now performed by an authenticated actor)

Unknown-account login failures are recorded only in `LoginAttempt` because there is no organization
to attach safely. Known-account failures also produce an `AuditLog` row.

## Data handling

- Passwords, password hashes, raw session tokens, raw CSRF tokens, and raw reset tokens are never
  written to either table.
- Login attempts store the normalized email; this is personal data. Restrict database and backup
  access accordingly.
- Details contain identifiers and policy outcomes, not credentials or file contents.
- Audit reads require `security.audit.view` and are limited to the authenticated organization.
- Retention and log rotation for `LoginAttempt` are future operational decisions. Do not silently
  delete security logs without an approved policy.

## Limitations

- There is no external SIEM, syslog forwarding, or alerting.
- There is no automatic anomaly detection.
- Application process logs are separate files under `LOG_DIR`; they must not contain request bodies,
  passwords, cookies, or tokens.
