# Concurrency Test Plan

## 1. Target

One Windows 11 laptop serving 10, 15, and 20 concurrently active authenticated LAN users. Phase 0
cannot execute the authenticated application test because authentication and business endpoints do
not exist. The synthetic database workload is the available Phase 0 evidence.

## 2. Required scenarios

| ID   | Scenario                                           | Status           |
| ---- | -------------------------------------------------- | ---------------- |
| C-01 | 10 concurrent sessions, mixed reads/writes         | PASS (synthetic) |
| C-02 | 15 concurrent sessions, mixed reads/writes         | PASS (synthetic) |
| C-03 | 20 concurrent sessions, mixed reads/writes         | PASS (synthetic) |
| C-04 | Concurrent student updates without lost updates    | PASS (synthetic) |
| C-05 | Concurrent attendance upserts without duplicates   | PASS (synthetic) |
| C-06 | Concurrent invoice/payment idempotency             | PASS (synthetic) |
| C-07 | Cross-organization and cross-branch probes         | PASS (synthetic) |
| C-08 | Foreign-key and integrity checks                   | PASS (synthetic) |
| C-09 | Online backup during load                          | PASS (synthetic) |
| C-10 | Restore and verify backup                          | PASS (synthetic) |
| C-11 | Real authenticated application endpoints, 10/15/20 | NOT AVAILABLE    |
| C-12 | Target Windows 11 laptop and physical LAN          | NOT TESTED       |

## 3. Command

```bash
npm run test:load -- --users 10,15,20 --iterations 1000 \
  --report docs/testing/evidence/load-test-2026-12-06.json
```

CI runs a short regression smoke with 100 operations per session.

## 4. Workload

- 25% student search.
- 15% student update with optimistic version check.
- 15% attendance upsert.
- 15% invoice creation with an idempotency key.
- 15% payment recording with an idempotency key.
- 10% financial report query.
- 5% document upload.
- 65% writes, 35% reads.

Each worker has its own SQLite connection. Write transactions use `BEGIN IMMEDIATE`. The harness
deliberately submits duplicate invoice/payment keys and runs cross-organization and cross-branch
probes. An online backup starts during the workload and is restored into a separate directory.

## 5. Acceptance

A run passes only when all of these hold:

- zero worker errors and zero worker exit failures;
- zero lost student updates;
- zero duplicate invoices or payments;
- zero tenant-scope violations;
- zero foreign-key violations;
- `integrity_check = ok`;
- expected invoice, payment, attendance, document, and audit counts;
- backup and restore both pass.

## 6. Actual Phase 0 evidence

| Sessions | Operations | Duration |    p95 |     p99 | Errors | Lost | Duplicate invoices/payments | Backup + restore |
| -------: | ---------: | -------: | -----: | ------: | -----: | ---: | --------------------------: | ---------------- |
|       10 |     10,000 |  1,829ms | 3.54ms | 19.34ms |      0 |    0 |                       0 / 0 | Passed           |
|       15 |     15,000 |  2,757ms | 4.26ms | 33.95ms |      0 |    0 |                       0 / 0 | Passed           |
|       20 |     20,000 |  3,582ms | 5.75ms | 37.58ms |      0 |    0 |                       0 / 0 | Passed           |

Full methodology and limitations: [concurrency-load-tests.md](concurrency-load-tests.md).

## 7. Physical verification procedure

On the target Windows 11 laptop:

1. Install Node 24 LTS and run `npm ci`, `npm run db:setup`, and `npm run build`.
2. Start in isolated LAN test mode only if approved, using the procedure in
   [LAN configuration](../deployment/lan-configuration.md).
3. Open 10, 15, and 20 authenticated browser sessions from separate LAN computers.
4. Exercise search, student update, attendance, invoice, payment, report, and upload operations.
5. Record p50/p95/p99 latency, errors, duplicate financial rows, and scope violations.
6. Run an online backup during the workload; restore it and verify `/api/health/ready`.
7. Repeat until the real authenticated workload meets the school's acceptance threshold.

Do not mark C-11 or C-12 as passed until this procedure is completed and recorded.

## 8. Offline operation

The runtime has no cloud API, external authentication service, or outbound network dependency. A
network-isolated execution test could not be performed in the OpenHands Cloud container
(`unshare -n` is not permitted). Therefore true offline operation is **NOT TESTED** here.

Local procedure:

1. Disconnect the laptop from the internet but keep the private LAN adapter enabled.
2. Start the application with `HOST=127.0.0.1` and confirm authenticated `/api/health/ready` returns 200.
3. Open `/ar` and `/en`, switch language, and confirm the pages render without internet access.
4. Upload and retrieve an attachment; confirm the file and audit row are stored locally.
5. Run `npm run backup` and `npm run verify:backup`.
6. Reconnect and confirm no cloud synchronization or outbound dependency is expected or present.
