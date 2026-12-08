# Facilities and Maintenance Test Results

## Environment

- Linux container workspace.
- Node.js and npm workspace from the repository lockfile.
- SQLite temporary databases created by `createTestDatabase`.
- Local school database backed up before migration.

## Commands executed

```bash
npm run typecheck
npm run lint
npm run test
npm run build
npm run backup
npm run db:setup
```

## Results

| Check                   | Status     | Evidence                                                 |
| ----------------------- | ---------- | -------------------------------------------------------- |
| Typecheck               | PASS       | `next typegen && tsc --noEmit` completed with no errors  |
| Lint                    | PASS       | ESLint completed with 0 errors                           |
| Full test suite         | PASS       | 31 files, 191 tests passed                               |
| Facilities tests        | PASS       | 8 tests passed                                           |
| Production build        | PASS       | Next.js build completed, facilities routes generated     |
| Local migration         | PASS       | `20261208200000_task_020_facilities_maintenance` applied |
| Backup before migration | PASS       | `SchoolData/backups/20261208-201624`                     |
| Windows 11 host test    | NOT TESTED | No Windows host in this environment                      |
| Physical LAN test       | NOT TESTED | No private school LAN in this environment                |

## Facilities test coverage

`apps/web/tests/facilities/facilities-maintenance.test.ts` covers:

1. Facility and component creation, plus duplicate facility code rejection.
2. Branch isolation for facility readers.
3. Restriction recording, availability bypass rejection, and restriction clearing.
4. Request approval separation, work-order lifecycle, costs, verification, close, and invalid transition rejection.
5. Safety-critical verification blocked without a passed inspection, then allowed after inspection completion.
6. Concurrent approvals where exactly one succeeds.
7. Event and work-order history preservation.
8. Report permission and cost report visibility.
9. Dashboard counters, every admin list query, and all eleven report queries.

## Local verification instructions

On the Windows 11 host, from the repository root:

```powershell
npm ci
npm run build:packages
npm run backup
npm run db:setup
npm run build
npm run start
```

Then sign in as an administrator and open:

- `http://127.0.0.1:3000/ar/admin/facilities`
- `http://127.0.0.1:3000/en/admin/facilities`

Create a facility, record an `UNSAFE` restriction, confirm availability changes are blocked, clear the restriction, create a request, approve it from a different account, create and close a work order, and confirm the audit trail.
