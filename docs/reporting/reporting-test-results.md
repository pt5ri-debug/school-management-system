# Task 022 Test Results

## Commands executed

```bash
npm run typecheck
npm run lint
npm run test
npm run test:concurrency
npm run build
npm run format:check
```

## Results

| Command                    | Result                                                       |
| -------------------------- | ------------------------------------------------------------ |
| `npm run typecheck`        | PASS                                                         |
| `npm run lint`             | PASS                                                         |
| `npm run test`             | PASS — 33 web test files, 223 tests; package tests 9 + 6 + 9 |
| `npm run test:concurrency` | PASS — 100 writes from 4 processes in 77 ms                  |
| `npm run build`            | PASS                                                         |
| `npm run format:check`     | PASS                                                         |

## Reporting test coverage

`apps/web/tests/reporting/reporting.test.ts` contains 12 passing tests:

- Reporting permission seed and catalog filtering.
- Unauthenticated reporting route returns 401.
- Executive dashboard branch scope and category redaction.
- 20 concurrent dashboard reads.
- Academic report branch scope.
- Unauthorized category and cross-branch rejection.
- Custom report allow-list and unknown-column rejection.
- Saved definition creation and role sharing.
- CSV export and cross-branch download rejection.
- Concurrent schedule dispatch exactly once.
- Data-quality detection for an active student without enrollment.
- Reporting audit events for view, export, and definition creation.

## Not tested

- Windows 11 physical laptop execution: NOT TESTED in this environment.
- Physical school LAN with 10/15/20 authenticated users: NOT TESTED in this environment.
- PDF Arabic rendering with a Windows font: NOT TESTED; requires `PDF_FONT_PATH` or a Windows
  Arial/Tahoma font at runtime.
