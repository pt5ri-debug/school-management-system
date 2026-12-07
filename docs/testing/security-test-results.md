# Security and Admission Test Results — Task 007, Task 008, and Task 010

Date: 2026-12-05
Environment: Linux development container, Node.js 24, npm workspaces, temporary SQLite databases.
These are automated route/service/integration results, not a Windows 11 physical-LAN test or an
external penetration test.

## Commands and results

| Command                   | Result | Evidence                                                                |
| ------------------------- | ------ | ----------------------------------------------------------------------- |
| `npm run format:check`    | Pass   | All matched files use Prettier code style.                              |
| `npm run lint`            | Pass   | ESLint completed with no errors.                                        |
| `npm run typecheck`       | Pass   | Shared packages built; Next.js type generation and `tsc --noEmit` pass. |
| `npm run prisma:validate` | Pass   | `prisma/schema.prisma` is valid.                                        |
| `npm run test`            | Pass   | Web: 17 files, 97 tests; packages: 4 files, 23 tests.                   |
| `npm run test:sqlite`     | Pass   | 5 files, 23 tests.                                                      |
| `npm run build`           | Pass   | Next.js production build completed; all auth/admin routes compiled.     |

`npm run test` includes 62 tests across the security and admission suites:

| Suite                                           | Tests | Focus                                                                                                        |
| ----------------------------------------------- | ----- | ------------------------------------------------------------------------------------------------------------ |
| `tests/security/auth.test.ts`                   | 12    | Login, cookies, Argon2id, CSRF, origin, rotation, lockout, reset, mass assignment                            |
| `tests/security/bootstrap.test.ts`              | 4     | Setup disabled/invalid token, first admin, one-time behavior                                                 |
| `tests/security/authorization.test.ts`          | 10    | RBAC, organization/branch isolation, upload authorization, deactivation                                      |
| `tests/security/sessions.test.ts`               | 7     | Independent sessions, expiry, revocation, concurrent logins/requests                                         |
| `tests/security/hardening.test.ts`              | 7     | Password hashing/policy, legacy PHC compatibility, DB boundaries, append-only attempts, expiry, token hashes |
| `tests/security/user-management.test.ts`        | 13    | Task 008 user CRUD, filters, profiles, branch scope, anti-escalation, lifecycle, role copy, dashboard/audit  |
| `tests/admissions/admission-enrollment.test.ts` | 9     | Task 010 lifecycle, documents, duplicates, capacity, concurrency, guardian links, branch isolation           |

## Manual HTTP smoke

A production build was started on a temporary SQLite database with a temporary bootstrap token.
The token, test password, and database were deleted after the run and are not in this repository.

| Request                                 | Result                                   |
| --------------------------------------- | ---------------------------------------- |
| `GET /en/setup`                         | 200                                      |
| `POST /api/v1/auth/setup`               | 201, first administrator created         |
| `POST /api/v1/auth/login`               | 200, session issued                      |
| `GET /api/health/ready`                 | 200, database `up`                       |
| `GET /api/health/live`                  | 200                                      |
| `POST /api/v1/auth/setup`               | 201, first organization/branch/admin     |
| `POST /api/v1/auth/login`               | 200, `sms_session` HttpOnly + `sms_csrf` |
| `GET /api/v1/auth/me`                   | 200 with administrator permissions       |
| `GET /en/admin`                         | 200                                      |
| `GET /en/admin/users`                   | 200                                      |
| `GET /en/admin/users/new`               | 200                                      |
| `GET /en/admin/roles`                   | 200                                      |
| `GET /en/admin/permissions`             | 200                                      |
| `GET /en/admin/branch-access`           | 200                                      |
| `GET /en/admin/sessions`                | 200                                      |
| `GET /en/admin/audit-log`               | 200                                      |
| `GET /en/admin/profiles`                | 200                                      |
| `GET /api/v1/auth/me` without a session | 401                                      |

## Covered scenarios

- Login succeeds with normalized email and fails generically for wrong password, disabled account,
  and unknown account.
- Lockout after the configured number of failures; successful login resets it.
- Session cookie is HttpOnly; CSRF cookie is not HttpOnly; both are SameSite=Strict.
- Session and CSRF values are stored only as SHA-256 hashes; raw values never appear in database
  responses or audit details.
- Login rotation revokes a prior session cookie.
- Logout and administrator revocation take effect immediately; other sessions remain valid.
- Idle and absolute expiry revoke the session and return 401.
- CSRF is required for unsafe cookie-authenticated routes; a mismatched origin is rejected.
- Strict schemas reject unknown fields such as a forged `organizationId`.
- A user with only view permission cannot create users.
- A role manager cannot grant a permission they do not hold.
- A user cannot change their own roles; an administrator cannot deactivate themselves.
- Cross-organization user updates return 404; cross-organization attachment reads return 404.
- Cross-branch uploads return 403; missing attachment permission returns 403.
- Deactivating a user revokes their sessions.
- 10 simultaneous logins create 10 independent sessions; 20 simultaneous authenticated reads
  succeed.
- Password change revokes other sessions while keeping the current session valid.
- One-time password reset tokens are hashed, expire, and cannot be reused.
- `login_attempts` and `audit_logs` reject update/delete at the database boundary.
- Task 010: draft/submit/approve, atomic student and guardian creation, document requirement and
  review, duplicate acknowledgement, capacity rollback, concurrent last-seat approval, enrollment,
  transfer, withdrawal, re-admission, and cross-branch application isolation.
- Task 008: account creation with category, username, employee number, profile, default branch, and
  forced password change; combined search/status/role/branch filters; profile cross-organization and
  already-linked rejection; self role/branch/lock rejection; branch-manager permission and branch
  escalation rejection; deactivation and lock session revocation; reset-token forced password
  change; guardian/student link type checks; dashboard and audit scoping; role copy/deactivation.
- Task 008: a branch manager cannot list, read, reset, or mutate an account in another branch.

## Not covered / limitations

- No physical Windows 11 laptop, Windows Firewall, or multi-device LAN test was run in this
  environment.
- No external penetration test, fuzzing campaign, or TLS configuration review.
- No MFA/SSO, email recovery, multi-organization identity, or break-glass CLI exists to test.
- The synthetic 10/15/20-session database benchmark is separate; it does not exercise the
  authenticated application routes. See
  [concurrency-load-tests.md](concurrency-load-tests.md).
- Test credentials and tokens are fake values created for disposable databases. No production
  secret or real personal data is used.

## Follow-up before school deployment

1. Run the same checks on the target Windows 11 laptop.
2. Perform a physical LAN test from a second device, including login, session expiry, and logout.
3. Decide whether TLS is required; if yes, add an approved terminator and set
   `SESSION_COOKIE_SECURE=true`.
4. Perform a restore drill and verify administrator recovery from backup.
5. Re-run the authenticated application load test with the real student/finance endpoints when
   those modules exist.
