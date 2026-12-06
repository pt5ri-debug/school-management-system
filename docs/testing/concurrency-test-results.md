# Concurrency Test Results

## 1. Status

**Synthetic SQLite benchmark: PASS.**

**Authenticated application workload: NOT TESTED.**

**Windows 11 laptop and physical LAN: NOT TESTED.**

This document records the actual Task 006 run. It is not a claim that the future authenticated
student/attendance/finance endpoints have been load-tested.

## 2. Environment

| Item           | Value                      |
| -------------- | -------------------------- |
| Date           | 2026-12-06                 |
| Host           | Linux container            |
| CPU            | AMD EPYC 9B14, 4 vCPUs     |
| Memory         | 15.6 GiB                   |
| Node.js        | v24.22.3                   |
| SQLite driver  | better-sqlite3 12.6.0      |
| Database       | Temporary SQLite, WAL mode |
| Authentication | Synthetic session IDs only |

The target Windows 11 laptop has not been benchmarked. Antivirus, Windows file locking, disk speed,
and LAN latency can change results.

## 3. Command

```powershell
npm run test:load -- --users 10,15,20 --iterations 1000 --report /tmp/task006-load.json
npm run test:concurrency
```

The mixed workload performs student search, student update, attendance upsert, invoice creation,
payment registration, financial report reads, and document metadata operations. Writes are 65% of
the workload. The harness uses a temporary representative schema, not the production Prisma schema.

## 4. Results

| Sessions | Operations | Duration |     p50 |     p95 |      p99 | Errors | Retries | Busy errors | Lost updates | Duplicate invoices | Duplicate payments | Scope violations | Backup + restore |
| -------: | ---------: | -------: | ------: | ------: | -------: | -----: | ------: | ----------: | -----------: | -----------------: | -----------------: | ---------------: | ---------------- |
|       10 |     10,000 | 1,840 ms | 0.11 ms | 3.67 ms | 18.66 ms |      0 |       0 |           0 |            0 |                  0 |                  0 |                0 | Passed           |
|       15 |     15,000 | 2,761 ms | 0.13 ms | 4.45 ms | 33.97 ms |      0 |       0 |           0 |            0 |                  0 |                  0 |                0 | Passed           |
|       20 |     20,000 | 3,715 ms | 0.14 ms | 8.42 ms | 53.91 ms |      0 |       0 |           0 |            0 |                  0 |                  0 |                0 | Passed           |

Overall: **PASS**.

Raw evidence: [load-test-2026-12-06-task006.json](evidence/load-test-2026-12-06-task006.json).

Separate four-process concurrency check: **100 writes in 80 ms, passed.**

## 5. Integrity checks

The harness checks after each scenario:

- `PRAGMA integrity_check = ok`;
- `PRAGMA foreign_key_check` returns no rows;
- expected invoice and payment rows match distinct idempotency keys;
- no duplicate invoice or payment rows;
- no lost student updates;
- no cross-organization or cross-branch read/write success;
- uploaded document metadata and files match;
- online backup while writes continue succeeds;
- restored copy opens with integrity and foreign-key checks passing.

## 6. What is proven

- SQLite handles the synthetic 10/15/20 mixed workload without corruption, lost updates, duplicate
  financial rows, scope leakage, or silent transaction failures.
- The online backup API creates a usable copy while writes are active.
- The restore path reopens and verifies the copied database.
- Bounded busy retry works under a real lock.

## 7. What is not proven

- No authenticated sessions, roles, or branch authorization.
- No production student, attendance, invoice, payment, report, or upload endpoints.
- No Next.js HTTP request path or LAN latency.
- No Windows 11, antivirus, SMB, or disk measurement.
- No multi-hour soak, large database, disk-full, or backup-encryption test.
- No PostgreSQL comparison because SQLite did not fail.
- No real school data.

The deployment gate remains open until the authenticated workload passes on the target laptop and
physical LAN.
