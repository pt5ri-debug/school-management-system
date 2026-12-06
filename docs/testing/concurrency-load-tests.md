# Concurrency and Capacity Validation

> Task 006 rerun: [concurrency-test-results.md](concurrency-test-results.md). The Task 006 run
> recorded 1,840 ms / 2,761 ms / 3,715 ms for 10 / 15 / 20 sessions with zero errors, lost updates,
> duplicates, or scope violations. The table below is the earlier Phase 0.5 evidence.

## 1. Status

**Conditional pass for SQLite at the database level. Not yet a school-readiness pass.**

The synthetic 10/15/20-session SQLite benchmark completed with zero worker errors, zero lost
updates, zero duplicate invoices or payments, zero tenant-scope violations, zero foreign-key
violations, and successful online backup plus restore.

However, Phase 0 does not implement authentication, students, attendance, invoices, payments, or
their HTTP endpoints. The test therefore uses synthetic sessions and a representative temporary
database schema. It does **not** prove that the future authenticated application and business
modules meet the target. The deployment gate in
[requirements.md](../requirements/requirements.md) remains open.

## 2. Environment

| Item              | Value                                                               |
| ----------------- | ------------------------------------------------------------------- |
| Date              | 2026-12-06                                                          |
| Execution host    | Linux container on the development machine                          |
| CPU               | AMD EPYC 9B14, 4 vCPUs                                              |
| Memory            | 15.6 GiB                                                            |
| Node.js           | v24.22.3                                                            |
| SQLite driver     | better-sqlite3 12.6.0                                               |
| Database          | SQLite, WAL mode, 10-second test busy timeout                       |
| Target deployment | One Windows 11 laptop; measurements are **not** from that laptop    |
| Data              | Synthetic organizations, branches, students, invoices, and payments |
| Authentication    | Synthetic session IDs only; production auth is not implemented      |

The target Windows 11 laptop has not been benchmarked. CPU, disk, antivirus, Windows file-locking,
and network conditions can change the result. Repeat this test on the actual laptop.

## 3. Workload

The harness is in `apps/web/load-test/`. It creates a temporary database, seeds two organizations
and three branches, and starts 10, 15, or 20 worker processes. Each worker opens its own SQLite
connection and performs 1,000 operations.

Operation mix per session:

| Operation               | Share | Concurrent behavior exercised                             |
| ----------------------- | ----: | --------------------------------------------------------- |
| Student search          |   25% | Concurrent reads with organization scope                  |
| Student record update   |   15% | Optimistic version check and compare-and-swap             |
| Attendance registration |   15% | Unique attendance key and upsert                          |
| Invoice creation        |   15% | Unique organization-scoped idempotency key                |
| Payment recording       |   15% | Unique organization-scoped idempotency key and invoice FK |
| Financial report query  |   10% | Concurrent reads while writes continue                    |
| Document upload         |    5% | File write plus metadata/audit transaction                |

Writes are 65% of the workload. Each write uses a short `BEGIN IMMEDIATE` transaction. Invoice and
payment attempts deliberately include duplicate idempotency-key submissions. Student updates use a
version column. Cross-organization and cross-branch probes run every ten operations.

An online backup starts 100 ms after the workers start, while the database is under write load. The
backup is then verified and restored to a separate directory for integrity and row-count checks.

## 4. Results

Run command for the evidence below:

```bash
npm run test:load -- --users 10,15,20 --iterations 1000 \
  --report docs/testing/evidence/load-test-2026-12-06.json
```

CI also runs a short regression smoke with 100 operations per session. The 1,000-operation run is the
capacity evidence; the CI smoke is only a regression check.

| Sessions | Operations | Duration | Throughput |    p50 |    p95 |     p99 |       Max | Errors | Lost updates | Duplicate invoices | Duplicate payments | Scope violations | FK violations | Backup + restore |
| -------: | ---------: | -------: | ---------: | -----: | -----: | ------: | --------: | -----: | -----------: | -----------------: | -----------------: | ---------------: | ------------: | ---------------- |
|       10 |     10,000 |  1,829ms |    5,467/s | 0.11ms | 3.54ms | 19.34ms |  432.93ms |      0 |            0 |                  0 |                  0 |                0 |             0 | Passed           |
|       15 |     15,000 |  2,757ms |    5,441/s | 0.12ms | 4.26ms | 33.95ms |  733.11ms |      0 |            0 |                  0 |                  0 |                0 |             0 | Passed           |
|       20 |     20,000 |  3,582ms |    5,583/s | 0.13ms | 5.75ms | 37.58ms | 1633.77ms |      0 |            0 |                  0 |                  0 |                0 |             0 | Passed           |

Observed data at 20 sessions:

- 3,001 invoices including the seeded invoice; 3,000 new invoice idempotency keys.
- 3,000 payments.
- 1,680 unique attendance keys.
- 1,000 uploaded documents and 1,000 matching files.
- 13,000 audit rows.
- SQLite `integrity_check = ok`.
- `foreign_key_check` returned no rows.
- Journal mode `wal`.
- Online backup and separate restore both passed.

Raw evidence: [load-test-2026-12-06.json](evidence/load-test-2026-12-06.json).

## 5. Verification details

### No lost updates

Each successful student update increments both `score` and `version` using:

```sql
UPDATE students
SET score = ?, version = version + 1, updated_at = ?
WHERE organization_id = ? AND id = ? AND version = ?
```

Workers retry when the compare-and-swap changes zero rows. After the run, the harness compares every
student's final score/version with the number of successful updates reported by all workers. Any
mismatch is a lost update.

### No duplicate financial rows

Invoice and payment inserts use organization-scoped unique idempotency keys and
`ON CONFLICT ... DO NOTHING`. Duplicate attempts are deliberate. After the run, the harness checks:

- total rows equal the expected number of successful first inserts;
- distinct idempotency keys equal total rows;
- duplicate-attempt counters are consistent.

### No tenant leakage

Every ten operations, workers attempt cross-organization and cross-branch reads and a cross-org
write using a student ID from the other scope. Any returned row or changed row is a scope violation.
The final run reported zero violations.

### Foreign keys and integrity

The temporary schema uses composite foreign keys for organization/branch/student ownership. Seeding
proves that an invalid organization/branch combination is rejected. After the workload,
`PRAGMA integrity_check` and `PRAGMA foreign_key_check` are run.

### SQLITE_BUSY / SQLITE_LOCKED handling

Production code has a bounded retry helper in `apps/web/lib/sqlite-retry.ts`. A real lock-contention
test in `apps/web/tests/sqlite/retry.test.ts` holds `BEGIN IMMEDIATE` on one connection, forces a
second writer to receive `SQLITE_BUSY`, releases the lock, and verifies that the write eventually
succeeds. This test passes.

During development, the harness first used deferred write transactions. At 20 sessions that produced
hundreds of busy retries and one worker failure. Switching write transactions to `BEGIN IMMEDIATE`
and increasing the retry budget produced the final zero-error runs. This is why later modules must
use immediate transactions for read-then-write operations and must not swallow busy errors.

### Backup and restore

The actual backup script runs while workers are writing. It uses the SQLite online backup API,
checkpoints WAL into a standalone database, writes a manifest, and verifies the copy. The harness
then copies the backup to a restore directory, opens the restored database, runs integrity and
foreign-key checks, and compares student/file counts.

## 6. Limitations

This evidence must not be presented as an authenticated 20-user application test. The following are
not covered:

- No production authentication, session expiry, password hashing, authorization, or role checks.
- No Next.js HTTP request path, middleware, React rendering, or network latency.
- No real student, attendance, invoice, payment, report, or upload API. The load-test schema is
  representative and temporary, not a Phase 1 production schema.
- No target Windows 11 laptop, Windows antivirus, SMB, or disk-throughput measurement.
- No multi-hour soak test, large database, large upload, or disk-full test.
- No backup encryption or off-device restore.
- No PostgreSQL comparison because SQLite did not fail the synthetic benchmark.

The benchmark uses 20 separate OS processes with separate SQLite connections, which is stricter than
one Next.js process sharing one Prisma connection. It does not replace an end-to-end application test.

## 7. Recommendation

**Retain SQLite for the current single-laptop, 10–20-user local-LAN profile**, with these mandatory
conditions:

1. One application instance owns the database; no horizontal writers.
2. All writes stay short and use `BEGIN IMMEDIATE` where the transaction reads before writing.
3. Busy/locked errors use bounded retry and eventually return a clear error; never silent failure.
4. Financial writes use organization-scoped idempotency keys.
5. Student and attendance updates use optimistic version checks or equivalent conflict handling.
6. Backups run online and are restored and verified on a schedule.
7. Before school deployment, repeat the 10/15/20-session test against the real authenticated
   application endpoints on the target Windows 11 laptop.

Do not declare the system ready for school deployment until condition 7 passes. If the real workload
fails, evaluate the simplest dependable local PostgreSQL installation. Do not add Docker, Redis, or
cloud services for this decision.
