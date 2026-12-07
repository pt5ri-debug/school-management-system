# Task 019 Test Results

## Commands executed

```bash
cd apps/web && NODE_ENV=test npx vitest run tests/procurement/procurement-management.test.ts
```

Result: 1 test file passed, 6 tests passed.

Covered scenarios:

- Procurement settings and opening stock adjustment with separate approval.
- Requisition → purchase order → goods receipt → posted stock.
- Stock issue, warehouse transfer, and stocktaking with posted variance.
- Fixed asset custody, maintenance, audit, and disposal.
- Permission denial and branch isolation.
- Concurrent issue approvals against limited stock (one approval succeeds, one is rejected).

## Regression executed

```bash
cd apps/web && NODE_ENV=test npx vitest run tests/hr/hr-management.test.ts
```

Result: 1 test file passed, 12 tests passed. This confirms the new migration applies to a disposable SQLite database without breaking accepted HR behavior.

## Full suite and concurrency

```bash
cd apps/web && NODE_ENV=test npx vitest run --no-file-parallelism
npm run test:concurrency
```

Result: 30 test files passed, 182 tests passed. SQLite concurrency check passed: 100 writes from 4 processes.

## Type and schema checks

```bash
npm run typecheck
npx prisma validate
npx prisma format
npx prisma generate
```

Result: PASS. `npm run lint`, `npm run build`, and `npm run format:check` also passed.

## Not yet executed

- Windows 11 physical laptop and real private-LAN browser testing.
- Browser-level UI testing of every route.

These are marked NOT TESTED until executed.
