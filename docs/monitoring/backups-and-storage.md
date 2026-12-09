# Backup and document-storage monitoring

## Backup status

The existing backup script writes `status.json` in `BACKUP_DIR` with:

- `lastStartedAt`, `lastCompletedAt`, `lastFailedAt`
- `lastFailureMessage` with filesystem paths removed
- `lastSuccessBackupId`
- `lastVerifiedAt`, `lastVerificationStatus`, `lastVerificationMessage`
- `durationMs`

Backup folders continue to use the existing `YYYYMMDD-HHMMSS` naming convention and manifest. The
monitoring service reads the latest valid folder and manifest; it does not invent backup evidence.

Status rules:

- Missing backup destination: `CRITICAL`.
- Destination exists but no backup: `WARNING`.
- Last failure newer than last success: `WARNING`.
- Backup older than 36 hours: `WARNING`; older than 72 hours: `CRITICAL`.
- Otherwise: `HEALTHY`.

## Verification

`POST /api/v1/admin/monitoring/backups/verify` requires `monitoring.backup.verify` and organization
access. It:

1. Finds the latest backup folder.
2. Validates the manifest format.
3. Confirms the database file exists and matches its recorded size and SHA-256.
4. Runs SQLite `integrity_check` and `foreign_key_check` on the backup copy.
5. Confirms upload file count and byte totals.
6. Records the result in `status.json`, a health-check run, and the audit log.

Verification is non-destructive. It does not restore, move, or delete school data.

## Document storage

`GET /api/v1/admin/monitoring/storage` reports upload-directory availability, document count, total
size, disk free percentage, and the last integrity check.

`POST /api/v1/admin/monitoring/storage/integrity-check` requires `monitoring.storage.check` and:

- Scans attachment metadata and files in the upload directory.
- Detects missing files, SHA-256 mismatches, and orphan files.
- Caps the scan at 5,000 files and reports truncation.
- Never deletes a file or attachment row.

A missing file is `CRITICAL`; hash mismatches or orphans are `WARNING`. Detected issues require an
authorized human review.

## Windows operations

- `Check-School-System.bat` calls the unauthenticated liveness endpoint and appends the result to
  `SchoolData/logs/health-check.log`. Full readiness and component health require an authenticated
  administrator session.
- `Backup-School-Data.bat` runs the existing backup script.
- `Verify-School-Backup.bat` runs `npm run verify:backup`.

Physical Windows execution is NOT TESTED in this environment.
