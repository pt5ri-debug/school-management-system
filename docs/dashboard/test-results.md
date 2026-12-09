# Dashboard Test Results

Environment: development Linux container, Node.js v24.22.3, SQLite through Prisma, 4 CPUs,
15.6 GiB RAM. Windows 11 and physical school-LAN validation were not available in this
environment.

## Commands actually executed

| Command                                                                                                | Result | Evidence                                                                               |
| ------------------------------------------------------------------------------------------------------ | ------ | -------------------------------------------------------------------------------------- |
| `npm run typecheck`                                                                                    | PASS   | `next typegen && tsc --noEmit` completed with exit code 0                              |
| `npm run lint`                                                                                         | PASS   | 0 errors; 6 pre-existing `react-hooks/exhaustive-deps` warnings in settings components |
| `npm run format:check`                                                                                 | PASS   | `All matched files use Prettier code style!`                                           |
| `npm test`                                                                                             | PASS   | 37 web test files, 285 tests; packages: shared 9, i18n 6, validation 9                 |
| `npm run test:sqlite`                                                                                  | PASS   | 6 test files, 25 tests                                                                 |
| `npm run test:concurrency`                                                                             | PASS   | `100 writes from 4 processes in 94 ms`                                                 |
| `npm run test:load -- --users 10,15,20 --iterations 1000`                                              | PASS   | table below                                                                            |
| `npm run build`                                                                                        | PASS   | Next.js production build completed; all new routes emitted                             |
| `prisma migrate diff --from-migrations prisma/migrations --to-schema prisma/schema.prisma --exit-code` | PASS   | `No difference detected.`                                                              |

## Dashboard-specific tests

`apps/web/tests/dashboard/dashboard.test.ts` contains 8 tests and passed independently:

- permission-filtered workspace access;
- denial for a workspace without permission;
- cross-branch student isolation in global search;
- branch isolation for user-account search;
- owner portal all-branch access and student aggregation;
- owner portal denial for a branch-limited user;
- dashboard preference persistence and validation;
- invalid or unauthorized widget/branch rejection.

The targeted command was:

```bash
cd apps/web
NODE_ENV=test npx vitest run tests/dashboard/dashboard.test.ts
```

Result: `Test Files 1 passed (1)`, `Tests 8 passed (8)`.

## Load test

```text
Users   Ops     Duration  Errors  p50     p95     p99     Retries Busy Lost DupInv DupPay Scope Backup Result
10      10000   1955ms    0       0.12ms  3.59ms  19.02ms 0       0    0    0      0      0     ok     PASS
15      15000   2897ms    0       0.13ms  4.29ms  34.06ms 0       0    0    0      0      0     ok     PASS
20      20000   3752ms    0       0.14ms  8.44ms  53.83ms 0       0    0    0      0      0     ok     PASS
Overall: PASS
```

This is the repository's synthetic SQLite mixed-workload benchmark, not an authenticated HTTP
load test of the dashboard routes. It confirms the new read-only aggregation did not change the
existing SQLite concurrency characteristics.

## Runtime smoke test

A production build was started against a disposable copy of the local database after applying all
migrations, including `20261213100000_task_027_role_based_dashboard`.

| Request                                    | Status |
| ------------------------------------------ | ------ |
| `GET /en/admin`                            | 200    |
| `GET /en/admin/owner`                      | 200    |
| `GET /en/admin/system`                     | 200    |
| `GET /en/admin/account`                    | 200    |
| `GET /en/admin/search?q=admin`             | 200    |
| `GET /en/admin/workspaces/finance`         | 200    |
| `GET /ar/admin`                            | 200    |
| `GET /ar/admin/owner`                      | 200    |
| `GET /ar/admin/workspaces/hr`              | 200    |
| `GET /en/admin/workspaces/not-a-workspace` | 404    |

Additional API checks:

| Check                                                                       | Result                            |
| --------------------------------------------------------------------------- | --------------------------------- |
| `POST /api/v1/admin/dashboard/preferences` with valid session, origin, CSRF | 200; stored and re-read           |
| Same POST without CSRF token                                                | 403 `csrf_failed`                 |
| Same POST with an unknown branch UUID                                       | 403 `branch_forbidden`            |
| Server log after smoke requests                                             | No unhandled error or stack trace |

The temporary database, upload directory, backup directory, session cookies, and server process
were removed after the smoke test.

## Windows 11 and LAN status

**NOT TESTED.** The following must be run on the target Windows 11 laptop and a real LAN client:

1. `npm run db:setup` and `npm run build` on the target laptop.
2. Start with the documented Windows launcher.
3. Sign in as an owner account and open `/en/admin/owner` and `/ar/admin/owner`.
4. Sign in as a branch-limited user and confirm the owner portal and other branches are denied.
5. Confirm dashboard preference persistence after a browser restart.
6. Confirm the page remains usable with 10–20 concurrent authenticated users.

Do not describe Task 027 as production-validated on Windows until those checks are recorded.
