# Final Database Decision

## 1. Decision

**Selected database: SQLite, conditionally approved for the current single-laptop, 10–20-user private-LAN deployment.**

The active stack is:

- SQLite database file;
- Prisma 7.10.1;
- `@prisma/adapter-better-sqlite3`;
- `better-sqlite3@12.6.0`;
- Node.js 24 LTS.

SQLite is not approved as a general-purpose multi-server database. The application assumes one
application instance owns one database file. PostgreSQL is the documented fallback if the real
authenticated workload fails, but it is not implemented or required by the current evidence.

## 2. Evaluation of SQLite

### Passed controls

| Control                | Current implementation                                               | Evidence                                                   |
| ---------------------- | -------------------------------------------------------------------- | ---------------------------------------------------------- |
| WAL mode               | `PRAGMA journal_mode = WAL` in `lib/db.ts`                           | Load harness reports `wal`                                 |
| Foreign keys           | `PRAGMA foreign_keys = ON` in application setup and tests            | Invalid references and composite branch ownership rejected |
| Busy timeout           | 5 seconds in production; 10 seconds in synthetic workers             | Lock-contention test passes                                |
| Busy retry             | Bounded retry for `SQLITE_BUSY` / `SQLITE_LOCKED`                    | `lib/sqlite-retry.ts`; real lock test passes               |
| Transactions           | Prisma transaction for attachment metadata plus audit                | Rollback test passes                                       |
| Read-then-write safety | `BEGIN IMMEDIATE` used by the synthetic write workload               | 10/15/20-session benchmark has zero busy errors            |
| Backup consistency     | SQLite online backup API, WAL checkpoint, standalone copy            | Backup hash, `integrity_check`, and upload counts pass     |
| Restore reliability    | Verified restore script with safety backup and explicit confirmation | Backup/restore round trip passes                           |
| Prisma compatibility   | Prisma 7 SQLite adapter and versioned migrations                     | `prisma validate` and `migrate deploy` pass                |
| Windows portability    | Single local file, no service, no Docker                             | Windows execution is **NOT TESTED**                        |

### Load evidence

The final Task 005/006 synthetic benchmark used 10, 15, and 20 worker processes, each performing
1,000 mixed operations:

| Sessions | Operations | Duration |     p95 |      p99 | Errors | Lost updates | Duplicate invoices/payments | Scope violations |
| -------: | ---------: | -------: | ------: | -------: | -----: | -----------: | --------------------------: | ---------------: |
|       10 |     10,000 | 1,840 ms | 3.67 ms | 18.66 ms |      0 |            0 |                       0 / 0 |                0 |
|       15 |     15,000 | 2,761 ms | 4.45 ms | 33.97 ms |      0 |            0 |                       0 / 0 |                0 |
|       20 |     20,000 | 3,715 ms | 8.42 ms | 53.91 ms |      0 |            0 |                       0 / 0 |                0 |

The harness uses a temporary representative schema. It is **not** an authenticated application
load test and does not prove the real student, attendance, invoice, payment, report, and upload
endpoints.

### SQLite limitations

- One writer process is assumed; horizontal multi-writer scaling is unsupported.
- SQLite type affinity is permissive; application validation and SQL checks are required.
- Long-running write transactions block other writers.
- A single laptop is a single point of failure; verified backups and restore drills are mandatory.
- A database file cannot be placed on a network share that multiple machines write to.
- Phase 0 does not encrypt backups.
- Windows file locking, antivirus, and disk behavior are not measured here.

## 3. Evaluation of local PostgreSQL

PostgreSQL was evaluated and rejected for this phase:

| Area                    | PostgreSQL assessment                                                                     |
| ----------------------- | ----------------------------------------------------------------------------------------- |
| Windows installation    | Requires a separate PostgreSQL service and installer/upgrade process.                     |
| Automatic startup       | Possible through a Windows service, but adds operational ownership.                       |
| Prisma compatibility    | Supported, but would require schema, migration, and adapter changes.                      |
| Concurrent transactions | Strong MVCC and row-level locking; technically suitable.                                  |
| Backup/restore          | Requires `pg_dump`/`pg_restore` or physical backup tooling and credential handling.       |
| Maintenance             | Service health, credentials, upgrades, vacuum/autovacuum, disk, and logs must be managed. |
| Resource consumption    | Higher baseline memory and process overhead than SQLite.                                  |
| Current need            | No evidence shows SQLite failing the approved 10–20-user local profile.                   |

PostgreSQL is not rejected forever. It is rejected **for the current verified scope** because it
adds a service dependency without a demonstrated failure.

## 4. Decision rule applied

SQLite is retained because:

1. the synthetic 10/15/20 workload completed without corruption, lost updates, duplicate financial
   rows, scope violations, or silent failures;
2. foreign-key, unique, check, and append-only protections are enforced at the database level;
3. a verified backup and restore path exists;
4. the deployment is one laptop with one writer instance.

The approval remains conditional until the real authenticated application workload passes on the
target Windows 11 laptop and physical LAN.

## 5. Operational requirements

- Use Node.js 24 LTS. Node 26 is unsupported by `better-sqlite3@12.6.0`.
- Run exactly one application writer instance.
- Keep the database, documents, and backups outside `public/`.
- Apply migrations only with `npm run prisma:migrate:deploy` on a deployed machine.
- Never use `prisma migrate reset` or `db push` on school data.
- Back up before every migration and run a restore drill before school use.
- Keep the laptop on a trusted private network; authentication is still a Phase 1 requirement.
- Do not put the database on a multi-writer SMB share.
- Do not claim offline synchronization; LAN deployment is not offline-first operation.

## 6. Migration path if SQLite fails

If the real authenticated workload fails, a separately approved migration task must:

1. stop writes and take a verified SQLite backup;
2. install the simplest dependable local PostgreSQL service;
3. create an explicit schema/type mapping, especially for exact money;
4. export and import data with reconciliation counts and hashes;
5. run integrity, authorization, backup, and restore tests;
6. keep the SQLite backup until the school signs off.

No database engine change is included in Task 006.
