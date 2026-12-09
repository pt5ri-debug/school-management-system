# Monitoring test results

Environment: Linux container, Node.js v24.22.3, 4 vCPU, 15.6 GiB RAM. The database is a temporary
SQLite database created by the real migration chain. No mocks are used for Prisma or SQLite.

## Commands and results

| Command                                                   | Result                                                                                   |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `npm run typecheck`                                       | PASS                                                                                     |
| `npm run lint`                                            | PASS with 6 pre-existing React Hook dependency warnings in settings components; 0 errors |
| `npm run format:check`                                    | PASS                                                                                     |
| `npm run test`                                            | PASS: 36 files, 277 tests                                                                |
| `npm run test:concurrency`                                | PASS: 100 writes from 4 processes in 92 ms                                               |
| `npm run test:load -- --users 10,15,20 --iterations 1000` | PASS for 10, 15, and 20 users                                                            |
| `npm run build`                                           | PASS                                                                                     |

The monitoring test file is `apps/web/tests/monitoring/monitoring.test.ts`. It contains 18 tests.

## Covered behavior

- Audit event hash creation and clean verification.
- Tampered hash detection.
- Concurrent audit inserts preserve the previous-hash chain.
- Audit search and branch isolation.
- Health snapshot and component status.
- Database `quick_check`, `integrity_check`, and foreign-key check.
- Missing and orphan document detection without deletion.
- Backup manifest verification and status-file update.
- Error-message redaction and local JSONL logging.
- Aggregate performance recording.
- Alert deduplication and lifecycle transitions.
- Cross-branch alert denial.
- Maintenance mode blocking business writes while allowing monitoring.
- Sanitized diagnostic package.
- Organization-wide monitoring denial for branch-only users.
- Dashboard API success for an authorized administrator.
- Unauthenticated readiness denial.
- CSRF rejection for maintenance changes.

## Load-test output

```text
Users   Ops     Duration        Errors  p50     p95     p99     Retries Busy    Lost    DupInv  DupPay  Scope   Backup  Result
10      10000   1916ms  0       0.12ms  3.7ms   19.81ms 0       0       0       0       0       0       ok      PASS
15      15000   3436ms  0       0.13ms  4.45ms  53.85ms 0       0       0       0       0       0       ok      PASS
20      20000   3801ms  0       0.14ms  8.46ms  54.19ms 0       0       0       0       0       0       ok      PASS
```

This is the existing synthetic SQLite mixed-workload benchmark. It is not an authenticated
monitoring-module load test.

## Not tested here

- Windows 11 execution.
- Physical school LAN execution.
- Real authenticated browser sessions on the target laptop.
- Long-running retention and backup rotation over weeks.
