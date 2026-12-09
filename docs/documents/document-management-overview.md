# Document management overview

Task 023 adds a local document management and digital archive module to the school system. It
registers, classifies, versions, approves, retains, and retrieves documents without introducing a
cloud service, object store, or a second file repository.

## Scope

Implemented:

- Organization document settings, numbering prefix, upload limit, allowed MIME types, approval
  policy, and separation of duties.
- Configurable document categories with bilingual names, confidentiality defaults, approval rules,
  optional custom metadata fields, and optional role-code restrictions.
- Document master records with bilingual titles, external reference, issuing authority, dates,
  tags, notes, branch scope, confidentiality, status, and lifecycle history.
- Immutable file versions with SHA-256 hashes and controlled restoration.
- Explicit associations to existing business records. A document is visible to a user who can view
  the document itself and at least one linked record, or who holds document/confidential authority.
- Review, approval, activation, archive, and restore workflow.
- Retention policies, legal holds, review dates, disposal approval, and disposal recording.
- Document access logs and audit events.
- CSV register export with formula-injection protection.
- Integrity scanning for missing files and hash mismatches.
- Bilingual admin UI at `/admin/documents` with RTL/LTR support.

Not implemented by this task:

- OCR, full-text indexing, or automatic content classification.
- Electronic signatures or legally binding approval evidence.
- External sharing links, email delivery, or cloud synchronization.
- Payroll, HR, or student-record schema changes.
- A second certificate or letter-generation engine. Existing student-affairs and HR document
  workflows remain authoritative for their own letters.

## Architecture

- Prisma models: `DocumentCategory`, `DocumentSetting`, `Document`, `DocumentVersion`,
  `DocumentTag`, `DocumentAssociation`, `DocumentApproval`, `DocumentRetentionPolicy`,
  `DocumentRetentionEvent`, `DocumentAccessLog`.
- Services: `apps/web/lib/documents/*`.
- Routes: `apps/web/app/api/v1/admin/documents/[...path]/route.ts`.
- UI: `apps/web/app/[locale]/admin/documents/*` and
  `apps/web/components/documents/documents-shell.tsx`.
- Files: existing `apps/web/lib/storage.ts` protected local upload storage under `UPLOAD_DIR`.
- Audit: existing `recordAuditEvent` and the module's `recordDocumentAudit` wrapper.

The module reuses `Attachment` rows rather than storing file metadata on document rows. This keeps
the existing upload validation, path safety, and backup behavior.

## Status labels

Document statuses are `DRAFT`, `PENDING_REVIEW`, `APPROVED`, `ACTIVE`, `ARCHIVED`, `EXPIRED`, and
`CANCELLED`. Transitions are explicit in `lib/documents/constants.ts`. Archived documents are not
deleted. Disposal is a separate, audited status change and file-removal step.
