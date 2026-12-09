# Database Restore

## 1. Purpose

Restore a verified local backup after data loss, failed migration, or disaster recovery. The restore
is deliberately guarded: it verifies the backup, creates a safety backup of current data, requires
explicit confirmation, and keeps the replaced files.

## 2. Preconditions

1. The application must be stopped. `Restore-School-Data.bat` and the script refuse to run when the
   managed PID in `.run/server.pid` is still alive.
2. The backup folder must contain `manifest.json`, `school.db`, and `uploads/`.
3. The backup must pass verification.
4. The current database and upload folders must be accessible and writable.
5. Keep enough disk space for a safety backup, staged copies, and replaced files.

## 3. Verify the backup first

Latest backup:

```powershell
npm run verify:backup
```

Specific backup:

```powershell
npm run verify:backup -- SchoolData/backups/20261206-134500
```

Verification checks the manifest, database SHA-256, `integrity_check`, foreign-key enforcement, and
upload file counts. Do not restore a backup that fails verification.

## 4. Restore with the script

Stop the application:

```powershell
Stop-School-System.bat
```

Restore a specific verified backup:

```powershell
npm run restore -- --backup SchoolData/backups/20261206-134500 --confirm RESTORE
```

Restore the latest backup:

```powershell
npm run restore -- --confirm RESTORE
```

The `--confirm RESTORE` text is mandatory. Without it, the script exits with an error and changes
nothing.

## 5. Windows wrapper

Double-click `Restore-School-Data.bat`, or run it from a terminal:

```powershell
Restore-School-Data.bat
Restore-School-Data.bat SchoolData\backups\20261206-134500
```

The batch file asks you to type `RESTORE`, then calls the same verified script.

## 6. What the restore does

1. Resolves and verifies the backup.
2. Checks that the managed application process is stopped.
3. Creates a verified safety backup of the current database and uploads.
4. Copies the backup database to a staging file and verifies it.
5. Copies backup uploads to a staging folder and verifies file counts/bytes.
6. Moves the current database to `school.db.replaced-<timestamp>`.
7. Moves the staged database into place.
8. Moves current uploads to `documents.replaced-<timestamp>`.
9. Moves staged uploads into place.
10. Runs `integrity_check` and `foreign_key_check` on the restored database.
11. If a swap or verification fails, attempts to restore the replaced files.

The backup source is never deleted or modified.

## 7. Post-restore validation

```powershell
Start-School-System.bat
```

Then check:

```powershell
Invoke-WebRequest http://127.0.0.1:3000/api/health # liveness; /api/health/ready requires an authenticated monitoring session
```

Expected: HTTP 200 with `{"status":"ok","checks":[{"name":"database","status":"up"}]}`.

Also:

- open `/ar` and `/en`;
- check a known organization, branch, academic year, and attachment;
- confirm the restored upload file opens;
- run `npm run backup` and `npm run verify:backup` again.

Keep the `.replaced-*` database and upload folders until the school confirms the restore. The
verified safety backup is the primary rollback source; `.replaced-*` is a short-term convenience.

## 8. Failure handling

| Failure                           | Action                                                                                    |
| --------------------------------- | ----------------------------------------------------------------------------------------- |
| Missing manifest or hash mismatch | Do not restore; choose another backup or recover the copy.                                |
| Integrity or foreign-key failure  | Do not restore; preserve the backup for diagnosis.                                        |
| Application still running         | Run `Stop-School-System.bat` and retry.                                                   |
| Safety backup fails               | Stop; do not overwrite current data.                                                      |
| Restore swap fails                | The script attempts to put replaced files back. Check messages and use the safety backup. |
| Disk full                         | Free space; never delete the last verified backup.                                        |
| Restored data looks wrong         | Stop the app and restore the pre-restore safety backup.                                   |

## 9. What is not covered

- Backup encryption and off-device restore.
- Restore on the target Windows 11 laptop and physical LAN.
- Point-in-time recovery; SQLite backup is a full-file snapshot.
- Automatic scheduled restore drills.
- A `DatabaseBackupLog` table; backup metadata is the filesystem manifest, which remains available
  even when the database is lost.

## 10. Test status

Automated tests cover:

- restore refusal without confirmation;
- successful restore of a mutated database and upload file;
- creation of a safety backup;
- post-restore `integrity_check` and `foreign_key_check`.

Windows batch/PowerShell execution and a real school laptop restore are **NOT TESTED**.
