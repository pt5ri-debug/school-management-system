# Database Selection

> Task 006 final decision and integrity evidence: [final-database-decision.md](final-database-decision.md).

## 1. Decision

**Use SQLite for the current single-laptop, 10–20-user local-LAN profile, conditionally.**

The active database is SQLite through Prisma 7, `@prisma/adapter-better-sqlite3`, and
`better-sqlite3@12.6.0`. PostgreSQL is not part of the active runtime and is not required by the
evidence collected so far.

The condition is that the real authenticated student, attendance, invoice, payment, report, and
upload endpoints must be load-tested on the target Windows 11 laptop before school deployment.

## 2. Why SQLite

- One local file is simple to install, back up, and restore.
- No PostgreSQL service, Docker, or cloud database is needed.
- WAL mode supports concurrent readers and short serialized writes.
- Foreign keys and schema constraints are enforced.
- The application assumes one writer instance, which matches one laptop.
- The full data set can be copied to an off-device backup.

## 3. Tested controls

| Control                | Implementation / evidence                                                      |
| ---------------------- | ------------------------------------------------------------------------------ |
| WAL mode               | `PRAGMA journal_mode = WAL`; load-test reports `wal`.                          |
| Foreign keys           | Enabled in application setup and tested with invalid references.               |
| Busy timeout           | 5 seconds in production; 10 seconds in the synthetic harness.                  |
| Busy/locked retry      | `lib/sqlite-retry.ts`; real lock-contention test passes.                       |
| Short transactions     | Attachment writes use one short Prisma transaction.                            |
| Read-then-write safety | Harness uses `BEGIN IMMEDIATE`; future modules must follow.                    |
| Optimistic updates     | Harness uses version compare-and-swap for students.                            |
| Financial idempotency  | Harness uses organization-scoped unique idempotency keys.                      |
| Backup                 | SQLite online backup, manifest, SHA-256, integrity check.                      |
| Restore                | Backup copied to a separate directory and reopened for integrity/count checks. |
| Integrity              | `PRAGMA integrity_check = ok`; `foreign_key_check` empty.                      |

## 4. Evidence summary

Execution host: 4 vCPU AMD EPYC 9B14, 15.6 GiB RAM, Linux container, Node 24.22.3. This is not the
target Windows laptop.

| Sessions | Operations |    p95 |     p99 | Errors | Lost updates | Duplicate invoices/payments | Backup + restore |
| -------: | ---------: | -----: | ------: | -----: | -----------: | --------------------------: | ---------------- |
|       10 |     10,000 | 3.67ms | 18.66ms |      0 |            0 |                       0 / 0 | Passed           |
|       15 |     15,000 | 4.45ms | 33.97ms |      0 |            0 |                       0 / 0 | Passed           |
|       20 |     20,000 | 8.42ms | 53.91ms |      0 |            0 |                       0 / 0 | Passed           |

The workload was 65% writes and 35% reads, covering student search/update, attendance upserts,
invoice creation, payment recording, financial report reads, and document uploads. Full evidence:
[concurrency-load-tests.md](../testing/concurrency-load-tests.md).

## 5. What the evidence does not prove

- It does not test authenticated sessions; authentication was added in Task 007 but the synthetic harness does not exercise it.
- It does not test the real business endpoints; they do not exist in Phase 0.
- It does not test Windows 11, Windows antivirus, Windows file locking, or a physical LAN.
- It does not test a multi-hour soak, a large database, disk-full behavior, or backup encryption.
- It does not benchmark PostgreSQL; PostgreSQL was not needed because SQLite did not fail.

## 6. When to reconsider PostgreSQL

Evaluate the simplest dependable locally installed PostgreSQL only if one or more of these occurs:

- The authenticated application workload fails on the target laptop.
- Multiple application writer instances are required.
- The database grows beyond the tested operating envelope and SQLite maintenance becomes unsafe.
- A required feature cannot be implemented correctly with SQLite.

Do not add Docker, a cloud database, Redis, or a microservice to solve a capacity problem.

## 7. Money rule

No monetary amount is stored in Phase 0. Future monetary columns must use integer minor units or
exact decimal strings, never floating point. Financial transactions must retain immutable
exchange-rate snapshots at transaction time.
