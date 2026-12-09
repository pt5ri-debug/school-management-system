# Document records and lifecycle

## Registration

`POST /api/v1/admin/documents/documents` accepts `multipart/form-data` with a `metadata` JSON part
and one `file` part. The service:

1. Validates the session, `documents.document.create`, and branch access.
2. Resolves an active category in the same organization.
3. Applies the category confidentiality default when none is supplied.
4. Validates MIME type, extension, file signature, and size against settings and category rules.
5. Stores the file through `saveUpload` under `UPLOAD_DIR`.
6. In one SQLite transaction, creates the `Attachment`, document row, first `DocumentVersion`, tags,
   associations, and audit event.
7. Deletes the stored file if the transaction fails.

Reference numbers use `NumberSequence` with the organization's configured prefix. The unique index
`(organization_id, reference)` prevents duplicates. A failed transaction does not consume a
committed reference.

## Lifecycle

```
DRAFT -> PENDING_REVIEW -> APPROVED -> ACTIVE -> ARCHIVED -> ACTIVE
DRAFT/PENDING_REVIEW/APPROVED -> CANCELLED
PENDING_REVIEW -> DRAFT (returned for correction)
```

- Submission is restricted to the creator or an authorized document manager.
- Approval requires `documents.document.approve`.
- When `separationOfDuties` is enabled, the creator cannot approve the same document.
- Activation requires an approved document.
- Archiving preserves metadata, versions, associations, and audit rows.
- Restoring an archived document returns it to `ACTIVE`; it does not create a new document.
- Disposal requires the dedicated disposal permission, an explicit reason, and no active legal hold.
  Disposed documents keep metadata and audit history but their file is removed.

## Editing

`PATCH /api/v1/admin/documents/documents/:id` updates permitted metadata. Status, reference, creator,
and version rows are not editable through this route. Sensitive changes are audited with before and
after values where the service records them.

## Views

`GET /api/v1/admin/documents/documents` returns paginated metadata filtered by the caller's branch
access and association access. It never returns file bytes. `GET .../documents/:id` returns metadata,
versions, tags, and permitted associations.

## Deletion

There is no ordinary hard-delete route. Disposal is the controlled path. This preserves the
employment, student, financial, and administrative history that documents may support.
