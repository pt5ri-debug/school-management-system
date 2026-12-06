# Backup Policy

## 1. Scope

The backup covers:

- the SQLite database;
- uploaded documents and attachments;
- a JSON manifest with hashes, sizes, counts, and timestamps.

The backup does not include `node_modules`, `.next`, logs, or temporary restore artifacts.

## 2. Backup types

| Type               | Trigger                                            | Command                                      |
| ------------------ | -------------------------------------------------- | -------------------------------------------- |
| Manual             | Before migration, restore, upgrade, or maintenance | `npm run backup` or `Backup-School-Data.bat` |
| Daily scheduled    | Windows Task Scheduler                             | `scripts/windows/install-backup-task.ps1`    |
| Pre-restore safety | Automatically before restore                       | `scripts/restore.mjs`                        |

The backup may run while the application is running. It uses the SQLite online backup API so the
database copy is consistent under WAL.

## 3. Destination and retention

`BACKUP_DIR` defaults to `../../SchoolData/backups` relative to `apps/web`, which is
`<repository>/SchoolData/backups`.

Each backup is a folder:

```text
YYYYMMDD-HHMMSS/
├── school.db
├── uploads/
└── manifest.json
```

If two backups start in the same second, the second folder gets a `-1`, `-2`, and so on suffix.
`BACKUP_RETENTION_DAYS` defaults to 14. Pruning runs only after a successful backup and removes old
timestamped folders. Copy important backups to a separate physical drive; do not rely only on the
laptop disk.

## 4. Integrity controls

The backup script:

1. opens the source database and uses `Database.backup()` (online backup API);
2. checkpoints WAL and converts the copy to a standalone file;
3. removes `-wal` and `-shm` sidecars from the copy;
4. copies uploads;
5. records database SHA-256, byte size, upload file count/bytes, timestamp, format version, and
   retention days in `manifest.json`;
6. runs `integrity_check` and foreign-key enforcement checks;
7. re-verifies the manifest, database hash, and upload counts.

`npm run verify:backup` verifies the latest backup. To verify a specific folder:

```powershell
npm run verify:backup -- SchoolData/backups/20261206-134500
```

## 5. Daily scheduled backup on Windows

Run once from an elevated PowerShell prompt:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\windows\install-backup-task.ps1 -Time 20:00
```

The task runs `scripts/windows/backup-daily.ps1`, which writes to
`SchoolData/logs/backup-task.log` and fails loudly if `npm run backup` fails.

Test the task manually:

```powershell
Start-ScheduledTask -TaskName 'SchoolManagementSystem-DailyBackup'
Get-ScheduledTaskInfo -TaskName 'SchoolManagementSystem-DailyBackup'
```

Windows Task Scheduler execution is **NOT TESTED** in the development environment.

## 6. Failure handling

- The backup exits non-zero on missing database, hash mismatch, integrity failure, upload mismatch,
  or retention/prune failure.
- Do not delete a failed backup automatically. Inspect the error and preserve the folder.
- If the disk is full, free space and create a new backup; do not overwrite the last good backup.
- If the scheduled task fails repeatedly, use the manual batch file and check
  `SchoolData/logs/backup-task.log`.

## 7. Security

- Backups contain school data. Restrict Windows folder permissions to the account that runs the
  application and authorized administrators.
- Do not commit backups, database files, uploads, or `.env` to Git.
- Phase 0 does not encrypt backups. Store off-device copies on an approved encrypted drive.
- Do not put secrets in backup manifests or logs.

## 8. Test status

Automated tests create a temporary database and uploads, create a backup, verify the hash and
integrity, mutate the source, restore the backup, and verify the original row and file. Windows
scheduled-task execution and physical off-device storage are **NOT TESTED**.
