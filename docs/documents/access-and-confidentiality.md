# Access and confidentiality

## Permission model

Document routes require an authenticated session and one of the document permissions. Each service
method then asserts its specific permission. Deny-by-default applies.

| Permission                     | Purpose                                       |
| ------------------------------ | --------------------------------------------- |
| `documents.dashboard.view`     | Dashboard counts                              |
| `documents.document.view`      | Metadata and permitted associations           |
| `documents.document.create`    | Register a document                           |
| `documents.document.update`    | Edit metadata                                 |
| `documents.document.download`  | Download a version                            |
| `documents.document.preview`   | Inline preview                                |
| `documents.document.version`   | Add or restore versions                       |
| `documents.document.associate` | Link or unlink business records               |
| `documents.document.approve`   | Submit, review, approve, reject, activate     |
| `documents.document.archive`   | Archive                                       |
| `documents.document.restore`   | Restore from archive                          |
| `documents.document.dispose`   | Approve and record disposal                   |
| `documents.confidential.view`  | Confidential and sensitive-category documents |
| `documents.category.view`      | View categories                               |
| `documents.category.manage`    | Create and edit categories                    |
| `documents.settings.manage`    | Organization settings                         |
| `documents.retention.view`     | View policies and retention state             |
| `documents.retention.manage`   | Create and assign policies                    |
| `documents.audit.view`         | Audit and access history                      |
| `documents.integrity.view`     | Integrity scan                                |
| `documents.integrity.manage`   | Integrity remediation                         |
| `documents.bulk.import`        | Bulk registration                             |
| `documents.export`             | CSV export                                    |
| `documents.template.manage`    | Template metadata                             |

Permissions are seeded by the Task 023 migration and also present in the security permission
catalog so bootstrap can upsert their metadata. The migration grants them to existing `ADMIN` and
`administrator` roles.

## Organization and branch isolation

- Every query includes the session organization.
- Branch-scoped documents require branch access through `assertBranchAccess` or
  `accessibleBranchIds`.
- Cross-organization identifiers return 404.
- Cross-branch identifiers return 404 for reads and downloads.
- Client-supplied branch, category, association, and actor identifiers are never trusted as
  authorization.

## Association-based visibility

A document linked to business records is visible only when the caller can view at least one linked
record, unless the caller has document-management authority. This prevents a user who can view
documents but not students from reading a student's document merely by guessing its identifier.
Administrators with document authority can see the document for archive management.

## Audit

The module writes `AuditLog` and `DocumentAccessLog` rows for registration, edits, lifecycle
changes, version operations, associations, retention, disposal, downloads, previews, and exports.
Audit rows contain actor, organization, branch, document, action, timestamp, and safe details. They
never contain file bytes, passwords, session tokens, or full storage paths.

## Transport

The existing local deployment uses plain HTTP on a trusted private LAN. Authentication and RBAC are
enforced, but transport encryption is not provided by this module. Use the approved HTTPS
terminator if confidentiality over the network is required.
