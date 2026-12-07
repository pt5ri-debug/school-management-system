# Authentication

## Status

Task 007 implements local authentication for the single-laptop, private-LAN deployment. It does not
implement cloud identity, email delivery, OAuth, SSO, MFA, or offline client authentication.

## Implemented controls

- Local user accounts are stored in `users` and belong to exactly one organization.
- Passwords are hashed with Argon2id using `hash-wasm` (19,456 KiB memory, two iterations,
  parallelism 1, 32-byte output). A unique salt is generated for every hash. The WebAssembly
  implementation avoids platform-specific native binaries on Windows and Linux deployments.
- Login is by normalized email and password. The same generic failure response is returned for an
  unknown email, a wrong password, a disabled account, or a temporarily locked account.
- Unknown-account attempts run a dummy Argon2 verification so the response is not an obvious
  timing oracle.
- Failed attempts are counted on the user. After `LOGIN_MAX_ATTEMPTS` failures the account is
  locked for `LOGIN_LOCK_MINUTES`. A successful login resets the counter and lock.
- Every attempt is written to the append-only `login_attempts` table. Known-account failures and
  successes also write an organization-scoped `AuditLog` event. Passwords and raw session/CSRF
  tokens are never written to either table.
- Successful login creates a new server-side session and revokes an existing session cookie when
  one was supplied. This prevents session fixation.
- Disabled users cannot authenticate, and their existing sessions are rejected and revoked.
- Logout revokes the current session and clears both cookies.

## Endpoints

| Method | Route                         | Authentication           | CSRF                        |
| ------ | ----------------------------- | ------------------------ | --------------------------- |
| POST   | `/api/v1/auth/login`          | Public                   | Not applicable before login |
| POST   | `/api/v1/auth/logout`         | Session                  | Required                    |
| GET    | `/api/v1/auth/me`             | Session                  | Not applicable              |
| POST   | `/api/v1/auth/password`       | Session                  | Required                    |
| POST   | `/api/v1/auth/reset-password` | One-time reset token     | Not applicable              |
| POST   | `/api/v1/auth/setup`          | One-time bootstrap token | Not applicable              |

All unsafe public endpoints also validate the `Origin` header when it is present. Cookie-authenticated
state changes require a double-submit CSRF token.

## Deliberate limits

- One user belongs to one organization. A future multi-organization identity model requires a
  separate design.
- There is no email-based recovery. Administrators issue a one-time local reset token; see
  [password-policy.md](password-policy.md).
- There is no MFA, OAuth, LDAP, or external identity provider.
- There is no offline-first authentication. Browser clients must reach the central laptop.

## Related documents

- [Password policy](password-policy.md)
- [Session management](session-management.md)
- [Authorization and RBAC](authorization-and-rbac.md)
- [Initial administrator setup](initial-admin-setup.md)
- [LAN security](lan-security.md)
