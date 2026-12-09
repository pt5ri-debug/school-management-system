# Backup and integrity

## What is backed up

The existing local backup includes:

- The SQLite database, including `documents`, `document_versions`, `document_categories`,
  `document_tags`, `document_associations`, `document_approvals`, `document_retention_*`, and
  `document_access_logs`.
- The entire `UPLOAD_DIR`, including document attachments.

The Task 023 test creates a document, runs `scripts/backup.mjs`, and verifies:

- The backup manifest reports at least one upload file.
- The backed-up database contains the document reference.
- The backed-up database contains the document version row.
- The stored file exists under `backup/uploads/<storage path>`.

## Restore

Use the existing guarded restore procedure:

```bash
npm run restore -- --backup <folder> --confirm RESTORE
```

After restore, verify a document opens and downloads. The database and upload tree must come from
the same backup; mixing them breaks attachment references.

## Integrity checks

`GET /api/v1/admin/documents/integrity` reports:

- Missing stored files.
- SHA-256 mismatches.
- Orphan uploads, where the storage implementation exposes them.

A missing file does not delete the document row. Restore the file from backup or record an
authorized disposal. Do not silently recreate a file or change its hash.

## Operational guidance

- Schedule backups with `Backup-School-Data.bat` or `npm run backup`.
- Keep `UPLOAD_DIR` and `BACKUP_DIR` on local disks, outside `public/`.
- Run a document integrity check after restore and after storage maintenance.
- Scan uploads with the school's local antivirus product; the application does not include one.
