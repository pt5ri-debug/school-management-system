# Backup and Restore

## 1. What is backed up

`npm run backup` / `Backup-School-Data.bat` creates a timestamped folder under `BACKUP_DIR`:

```text
SchoolData/backups/YYYYMMDD-HHMMSS/
├── school.db
├── uploads/
└── manifest.json
```

The database copy is made with the SQLite online backup API. WAL is checkpointed into a standalone
database file, sidecar files are removed, and `integrity_check` is run. The manifest records the
database SHA-256, byte size, upload file count/bytes, creation time, and retention policy.

## 2. Create a backup

```powershell
npm run backup
```

or double-click `Backup-School-Data.bat`. The application may remain running. The backup script
does not reset or delete user data.

## 3. Verify a backup

Latest:

```powershell
npm run verify:backup
```

Specific folder:

```powershell
npm run verify:backup -- SchoolData/backups/20261206-134500
```

Verification checks the manifest, database hash, `integrity_check`, foreign-key enforcement, and
upload file counts.

## 4. Restore

Use the guarded restore script. It verifies the backup, creates a safety backup of current data,
requires explicit confirmation, restores the database and uploads, and verifies the result.

1. Stop the application with `Stop-School-System.bat`.
2. Verify the chosen backup with `npm run verify:backup -- <folder>`.
3. Restore with:
   `npm run restore -- --backup <folder> --confirm RESTORE`.
4. Or run `Restore-School-Data.bat` and type `RESTORE` when prompted.
5. Start the application and check authenticated `/api/health/ready` or unauthenticated `/api/health`.
6. Keep the safety backup and `.replaced-*` files until the school confirms the restored data.

Full procedure and failure handling: [database-restore.md](database-restore.md). Daily scheduling:
[backup-policy.md](backup-policy.md).

## 5. Retention and off-device copies

`BACKUP_RETENTION_DAYS` defaults to 14. Pruning runs only after a successful backup. Copy verified
backups to a separate physical drive or approved school storage. Phase 0 does not encrypt backups.

## 6. Test status

The online backup, manifest verification, and restore-to-a-separate-directory checks pass in the
automated test environment. Windows-specific restore on the target laptop is **NOT TESTED**.
