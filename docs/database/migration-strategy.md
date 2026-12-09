# Migration Strategy

## 1. Principles

- Prisma Migrate owns schema versions.
- Committed migration SQL is the source of truth, including SQLite checks, partial indexes,
  triggers, and table rebuilds that Prisma cannot express.
- No `prisma migrate reset` on a school laptop.
- No `prisma db push` against real data.
- No automatic migration, database reset, or database recreation on application startup.
- A backup is taken before a deployed migration.
- Migrations are tested on a disposable database, never production data.
- A migration that cannot preserve existing rows must fail safely and be corrected before retry.

## 2. Current migrations

| Migration                                       | Purpose                                                                                                                          |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `20261206133923_init`                           | Phase 0 foundation tables, indexes, and initial checks                                                                           |
| `20261206165925_task_006_database_finalization` | Exchange-rate configuration, academic-year checks, one-active-year index, composite branch ownership, audit append-only triggers |

Task 006 rebuilds `academic_years`, `attachments`, and `audit_logs` to add constraints SQLite cannot
attach with `ALTER TABLE`. The rebuild copies all rows, drops the old table, renames the new table,
and recreates indexes. The migration test verifies that existing rows survive.

## 3. Development commands

Create a migration after changing `schema.prisma`:

```powershell
npm run prisma:migrate
```

Apply committed migrations without creating new ones:

```powershell
npm run prisma:migrate:deploy
```

Full local setup:

```powershell
npm run db:setup
```

Do not use these commands against a real school database without a verified backup.

## 4. Deployment procedure

1. Stop the application with `Stop-School-System.bat`.
2. Run `npm run backup` and `npm run verify:backup`.
3. Record the current migration status:
   `cd apps/web; npx prisma migrate status`.
4. Apply migrations:
   `npm run prisma:migrate:deploy`.
5. Confirm the status is up to date.
6. Start the application and check authenticated `/api/health/ready` or unauthenticated `/api/health`.
7. Check `/api/v1/status` and a small read-only screen.
8. Keep the pre-migration backup until the school signs off.

## 5. Preflight checks for Task 006

Run these read-only queries before applying Task 006 to an existing database:

```sql
-- More than one active year in an organization would fail the partial unique index.
SELECT organization_id, COUNT(*) AS active_count
FROM academic_years
WHERE is_active = 1
GROUP BY organization_id
HAVING COUNT(*) > 1;

-- Invalid date ranges would fail the rebuilt CHECK constraint.
SELECT id, organization_id, starts_on, ends_on
FROM academic_years
WHERE ends_on <= starts_on;

-- Cross-organization branch references would fail the composite foreign key.
SELECT a.id, a.organization_id, a.branch_id
FROM attachments a
JOIN branches b ON b.id = a.branch_id
WHERE b.organization_id <> a.organization_id;

SELECT l.id, l.organization_id, l.branch_id
FROM audit_logs l
JOIN branches b ON b.id = l.branch_id
WHERE b.organization_id <> l.organization_id;
```

If any query returns rows, do not apply the migration. Preserve a backup, correct the data through a
reviewed script, and rerun the checks.

## 6. Disposable migration validation

The automated suite applies every migration to a fresh temporary SQLite file and also applies the
Task 006 migration to a database containing existing rows:

```powershell
npm run test:sqlite
npx prisma validate
```

The migration-preservation test covers organization, branch, academic year, attachment, and audit
rows, then runs `integrity_check` and `foreign_key_check`.

A deploy smoke test should also use a disposable path:

```powershell
$env:DATABASE_URL = "file:$env:TEMP\sms-migration-test.db"
npm run prisma:migrate:deploy
```

Never point this test at `SchoolData/database/school.db`.

## 7. Failure recovery

If a migration fails:

1. Do not start the application.
2. Do not delete the database.
3. Inspect the error and `_prisma_migrations`.
4. Stop all application processes.
5. Restore the latest verified pre-migration backup with `Restore-School-Data.bat` or
   `npm run restore -- --backup <folder> --confirm RESTORE`.
6. Verify `integrity_check`, `foreign_key_check`, and application readiness.
7. Correct the migration or data and repeat on a disposable copy first.

If the migration was applied but the application fails, restore the pre-migration backup rather than
editing the live database by hand. Keep the failed database copy for diagnosis.

## 8. Rollback limits

SQLite migrations are not automatically reversible. Rollback is backup-based. A migration must
therefore be tested with representative rows before deployment. The `.replaced-*` files created by
restore are a short-term local recovery aid; the verified backup is the authoritative recovery
source.
