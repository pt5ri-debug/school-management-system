# Session Management

## Design

Sessions are server-side records in the `sessions` table. The browser receives an opaque random
token in the `sms_session` cookie. The database stores only the SHA-256 hash of that token.

| Setting                  | Default | Notes                                                      |
| ------------------------ | ------- | ---------------------------------------------------------- |
| `SESSION_IDLE_MINUTES`   | `30`    | Sliding inactivity limit, bounded by absolute expiry.      |
| `SESSION_ABSOLUTE_HOURS` | `12`    | Hard maximum lifetime from login.                          |
| `SESSION_COOKIE_SECURE`  | `false` | Set `true` only when the application is served over HTTPS. |

Cookies:

- `sms_session`: `HttpOnly`, `SameSite=Strict`, `Path=/`, expiry at the absolute session limit.
- `sms_csrf`: not `HttpOnly` so the same-origin UI can read it; `SameSite=Strict`, `Path=/`.
- `Secure` is added when `SESSION_COOKIE_SECURE=true` or `APP_ORIGIN` is an HTTPS URL.

## Lifecycle

- Login creates a new random session token and CSRF token.
- If the request already carries a session cookie, that prior session is revoked before the new one
  is created.
- Each authenticated request reloads the session, user, active roles, permissions, and branch access
  from SQLite. There is no stale in-process permission cache.
- `last_seen_at` and the idle expiry are refreshed at most once per minute to avoid a write on every
  request.
- Idle or absolute expiry revokes the session and returns 401.
- Logout, administrator revocation, account deactivation, password change, and password reset revoke
  the relevant sessions.
- Session records are retained for audit/history; they are marked revoked rather than silently
  deleted.

## CSRF

All unsafe cookie-authenticated requests must include `x-csrf-token`. The header must match the
`sms_csrf` cookie and the session's stored CSRF hash. Missing or mismatched values return 403
`csrf_failed`. `Origin` is also checked when supplied.

## Limitations

- No JWT or stateless session is used; every authenticated request performs a SQLite read.
- There is no device fingerprint binding, IP allowlist, or MFA.
- HTTP on the LAN does not provide transport confidentiality. Use HTTPS or a trusted private network.
- There is no offline session or client-side session cache.
