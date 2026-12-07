# HR Test Results

Date: 2026-12-07

## Commands and results

| Command                                                      | Result                             |
| ------------------------------------------------------------ | ---------------------------------- |
| `npm run typecheck`                                          | PASS                               |
| `npm run lint`                                               | PASS                               |
| `npm run test -w @sms/web -- tests/hr/hr-management.test.ts` | PASS (10 tests)                    |
| `npm run test -w @sms/web -- --no-file-parallelism`          | PASS (28 files, 161 tests)         |
| `npm run test:sqlite`                                        | PASS (6 files, 25 tests)           |
| `npm run test:concurrency`                                   | PASS (100 writes from 4 processes) |
| `npm run build`                                              | PASS                               |

The default parallel `npm run test` run hit the existing 10-second `beforeAll` migration timeout in
several unrelated suites because many SQLite test databases were created at once. Running the same
suite with `--no-file-parallelism` passed completely. This is an environment/test-runner constraint,
not an HR test failure.

## HR coverage

The HR suite covers:

- Default configuration and employee creation.
- Employee-number uniqueness.
- Assignment history and overlap rejection.
- Contract approval, activation, renewal, and audit.
- Staff attendance, duplicate prevention, correction approval, and audit.
- Leave policy, balance reservation, approval, overlap rejection, and unauthorized approval.
- Performance scoring, approval, and post-approval edit rejection.
- Training attendance and development plans.
- Employee requests, letter issuance, and reprint history.
- Cross-branch employee access denial.
- Confidential-note filtering and unauthorized note creation.
- Self-service isolation between employees.
- Separation between self-service access and administrative HR routes.
- Concurrent leave requests cannot overbook a balance.
- Report generation and export audit.
- Route-level export and document-download permission denial.

## Not tested

- Windows 11 physical installation.
- Physical school LAN with 10-20 real users.
- Biometric attendance devices or file imports.
- Payroll, salary data, and finance integration beyond the documented boundary.
