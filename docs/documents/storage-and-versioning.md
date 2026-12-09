# Storage and versioning

## File storage

Document files use the existing attachment storage:

- `saveUpload` writes outside `public/` under `UPLOAD_DIR`.
- Original filenames are metadata only. Stored names are generated and path-safe.
- MIME type, extension, and file signature are checked before storage.
- Size is limited by organization settings and the global upload limit.
- The stored SHA-256 hash is recorded on the attachment and version.

No file is served from `public/`. Downloads and previews pass through the authenticated route.

## Versioning

Each upload creates a `DocumentVersion` row:

- `versionNumber` is unique per document.
- Exactly one version is current.
- Previous versions become `SUPERSEDED`; they are not deleted.
- `revisionDescription` records the reason for the new version.
- `sha256`, `originalName`, `mimeType`, `sizeBytes`, and `attachmentId` are immutable.

`POST .../documents/:id/versions` adds a version. `POST
.../documents/:id/versions/:versionId/restore` copies an earlier version's attachment into a new
version. Restoration never rewrites history.

## Download and preview

`GET .../documents/:id/file` returns the current version. Add `versionId` for a specific version and
`mode=preview` for inline display. Every download and preview writes a `DocumentAccessLog` row and
an audit event. Preview is limited to PDF and image MIME types.

Responses use:

- `Content-Type` from the stored MIME type.
- `X-Content-Type-Options: nosniff`.
- `Content-Security-Policy: default-src 'none'; sandbox`.
- `Cache-Control: private, no-store`.
- RFC 5987 `filename*` plus a sanitized ASCII fallback.

## Integrity

`GET .../integrity` checks stored files for missing paths and SHA-256 mismatches. It is restricted to
`documents.integrity.view`. The result is advisory; remediation is a separate authorized action.

## Limits

- 20 files per bulk registration request.
- 500 candidate rows are loaded before access filtering and pagination. For the target 10–20-user
  school deployment this is acceptable; a larger archive should add database-side access filters.
- No virus scanning is included. A local antivirus product should scan `UPLOAD_DIR` operationally.
