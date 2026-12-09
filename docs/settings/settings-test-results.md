# Task 024 test results

All commands were run from the repository root unless noted. No test was run against real school
data.

## Settings integration suite

Command:

```bash
cd apps/web
npx vitest run tests/settings/system-settings.test.ts
```

Result:

```text
Test Files  1 passed (1)
Tests       23 passed (23)
```

Coverage:

- Organization profile update and configuration-history append.
- Safe restore of a previous organization value and rejection of a non-restorable key.
- Branch isolation on list, read, and update.
- Organization edit denial for a branch-scoped actor.
- Numbering scheme creation, 20 concurrent allocations, unique references, issuance history, duplicate
  rejection, immutable-code rejection, and branch-scope denial.
- Reference-data category/value creation, duplicate rejection, and all-branch denial for
  organization-wide categories and translations.
- Protected translation rejection, business override creation, listing, and deletion.
- Per-user preference versioning and isolation from another user.
- Read-only security status with no password/session fields and permission denial.
- Module ownership list and empty backup status.
- Dashboard branch-count and recent-history isolation.
- Organization import preview denial for a branch-scoped actor and branch-only preview success.
- Export without secrets and restricted-user export denial.
- Import preview/apply, unknown-branch rejection, rollback, and system reference-data protection.
- Logo upload, read, and cross-branch denial.
- API route unauthenticated 401, CSRF-less write 403, export without secrets, and restricted settings 403.

## Full repository test suite

Command:

```bash
npm run test
```

Result:

```text
@sms/shared:     2 files, 9 tests passed
@sms/i18n:       1 file,  6 tests passed
@sms/validation: 1 file,  9 tests passed
@sms/web:       35 files, 259 tests passed
```

A first run found one regression: the organization-table rebuild in the new migration had dropped the
existing currency-precision check constraint. The migration was corrected to recreate the existing
check constraints plus checks for the new display columns. `tests/sqlite/local-first.test.ts` then
passed all 10 tests.

## Concurrency

Command:

```bash
npm run test:concurrency
```

Result:

```text
SQLite concurrency check passed: 100 writes from 4 processes in 83 ms.
```

The settings suite additionally issues 20 simultaneous numbering allocations and verifies 20 unique
references and sequence values 1–20.

Synthetic mixed-workload benchmark:

```bash
npm run test:load -- --users 10,15,20 --iterations 1000
```

```text
Users  Ops    Duration  Errors  p95      Result
10     10000  1824ms    0       3.37ms   PASS
15     15000  2760ms    0       4.34ms   PASS
20     20000  3938ms    0       8.42ms   PASS
```

This benchmark exercises the SQLite adapter and mixed transactional writes, not the authenticated
settings HTTP routes.

## Static checks

```text
npm run lint        PASS (0 errors, 6 React hook dependency warnings)
npm run typecheck   PASS
npm run build       PASS
npm run format:check PASS
```

## Windows 11 and physical LAN

Status: **NOT TESTED**. This environment is Linux and does not provide a Windows 11 host or a physical
school LAN.

Local verification instructions:

1. On the Windows 11 host, run `npm ci`, `npm run db:setup`, and `npm run dev`.
2. Sign in as an administrator and open `/en/admin/settings` and `/ar/admin/settings`.
3. Verify organization and branch edits, Arabic/English switching, RTL form direction, logo upload,
   numbering allocation, translation overrides, preferences, history restore, and import preview.
4. Open the app from a second LAN device using the configured host and port and repeat the permission
   checks with a branch-scoped account.
5. Run `npm run test` and `npm run test:concurrency` on the Windows host.
