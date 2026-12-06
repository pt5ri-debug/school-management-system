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

1. Stop the application with `Stop-School-System.bat`.
2. Take a safety copy of the current database and documents.
3. Verify the chosen backup with `npm run verify:backup -- <folder>`.
4. Copy the backup `school.db` to the configured database path.
5. Copy the backup `uploads/` contents to the configured documents folder.
6. Start the application and check `/api/health/ready`.
7. Keep the previous copy until the school confirms the restored data.

With the recommended layout, the targets are `SchoolData/database/school.db` and
`SchoolData/documents`.

## 5. Retention and off-device copies

`BACKUP_RETENTION_DAYS` defaults to 14. Pruning runs only after a successful backup. Copy verified
backups to a separate physical drive or approved school storage. Phase 0 does not encrypt backups.

## 6. Test status

The online backup, manifest verification, and restore-to-a-separate-directory checks pass in the
automated test environment. Windows-specific restore on the target laptop is **NOT TESTED**.
