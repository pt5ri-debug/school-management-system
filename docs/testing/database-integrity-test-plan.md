# Database Integrity Test Plan

## 1. Purpose

Define the database checks required for Task 006 and record what is actually implemented. Tests use
temporary SQLite files and synthetic data only. No real school data is used.

## 2. Test matrix

| Area                            | Test                                                             | Status                   |
| ------------------------------- | ---------------------------------------------------------------- | ------------------------ |
| Prisma schema                   | `npx prisma validate`                                            | Passed                   |
| Migrations                      | Apply all migrations to a fresh temporary database               | Passed                   |
| Migration preservation          | Apply Task 006 over existing rows                                | Passed                   |
| Foreign keys                    | Invalid organization/branch references rejected                  | Passed                   |
| Unique constraints              | Duplicate branch code and duplicate active year rejected         | Passed                   |
| Organization isolation          | Cross-organization branch read/write returns no rows             | Passed                   |
| Branch isolation                | Attachment/audit row with another organization's branch rejected | Passed                   |
| Student enrollment integrity    | Admission approval, capacity rollback, transfer, withdrawal      | Passed (Task 010)        |
| Financial Decimal precision     | Exchange-rate exact text and invalid-format checks               | Passed for configuration |
| Payment duplicate prevention    | No invoice/payment tables in Phase 0                             | Deferred                 |
| Transaction rollback            | Failed multi-step transaction leaves no row                      | Passed                   |
| Audit append-only               | Update/delete triggers abort                                     | Passed                   |
| Academic year dates             | End date must be after start date                                | Passed                   |
| One active academic year        | Partial unique index rejects a second active year                | Passed                   |
| Backup integrity                | Manifest, SHA-256, integrity, upload counts                      | Passed                   |
| Restore integrity               | Confirmation, safety backup, database/uploads restore            | Passed                   |
| Concurrent operations           | Synthetic 10/15/20-session workload                              | Passed with limitations  |
| Windows 11 physical laptop      | Actual OS, antivirus, disk, LAN                                  | NOT TESTED               |
| Authenticated business workload | Real student/attendance/finance endpoints                        | NOT TESTED               |

## 3. Commands

```powershell
npm run test:sqlite
npm run test
npm run test:concurrency
npm run test:load -- --users 10,15,20 --iterations 1000
npm run prisma:migrate:deploy
npx prisma validate
npm run build
```

## 4. Automated test files

| File                                                     | Coverage                                                                                           |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `apps/web/tests/sqlite/local-first.test.ts`              | Foundation schema, foreign keys, scoping, attachments, audit, backup                               |
| `apps/web/tests/sqlite/database-integrity.test.ts`       | Composite branch ownership, academic-year invariants, audit immutability, exchange rates, rollback |
| `apps/web/tests/sqlite/migration-safety.test.ts`         | Task 006 migration preserves existing rows                                                         |
| `apps/web/tests/sqlite/restore.test.ts`                  | Backup/restore confirmation, safety backup, data and uploads                                       |
| `apps/web/tests/sqlite/retry.test.ts`                    | Real SQLite busy retry                                                                             |
| `apps/web/tests/admissions/admission-enrollment.test.ts` | Admission lifecycle, documents, duplicates, capacity, concurrency, branch isolation                |
| `apps/web/tests/sqlite/apply-migrations.ts`              | Shared disposable migration helper                                                                 |

## 5. Deferred tests

These cannot be honestly claimed in Task 006 because the tables or workflows do not exist:

- attendance duplicate prevention;
- exam/grade integrity and report-card reproducibility;
- invoice/payment Decimal arithmetic and allocation balance;
- payment idempotency and duplicate-payment prevention;
- cross-branch role authorization;
- portal/self-service authorization;
- backup encryption and off-device restore;
- physical Windows 11 and LAN behavior.

The synthetic load harness includes representative invoice/payment/student tables, but they are
temporary test schema, not production tables.

## 6. Acceptance rule

Task 006 is not a claim that the full school system is production-ready. It is a database foundation
pass. The deployment gate remains open until the real authenticated workload passes on the target
laptop.
