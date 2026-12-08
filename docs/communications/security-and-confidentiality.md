# Security and confidentiality

## Authorization

Every service operation checks a specific permission and resolves branch access from the authenticated
context. The module does not trust employee, department, branch, audience, manager, or reviewer ids
sent by the browser.

Permission groups cover dashboard, announcements, audiences, templates, notifications, requests,
assignment, responses, events, reports/export, audit, settings, and attachments. The migration grants
all `communications.*` permissions to `ADMIN` and `administrator`; staff receive announcement view,
request view/create, and attachment view.

## Read boundaries

- Branch-scoped announcements, events, and requests require branch access.
- Organization-wide announcements require organization-wide authority to create.
- Requests are visible only to the requester, assignee, or request view/manage holders.
- Internal request messages require response permission.
- Notification queries are always filtered by the authenticated user id.
- Reports use accessible branch ids.
- Attachment downloads re-check the parent record, branch, and link before reading the file.

## Write boundaries

- Unsafe admin routes require same-origin and CSRF validation.
- Published announcements/events and append-only history are protected by service rules and SQLite
  triggers.
- A published announcement cannot be deleted.
- Request transitions are explicit; conditional updates return 409 on concurrent changes.
- Concurrent publication uses a conditional status update; a second publisher gets 409 and the
  notification dedupe index prevents duplicate delivery.
- Attachments use existing MIME, size, filename, storage-path, and download checks.

## Audit

Audit events cover announcement creation/update/transitions, event creation/transitions, request
creation/transitions, template changes, report exports, and attachment links. Workflow tables preserve
append-only revisions and status history. Audit details contain identifiers, statuses, reasons, and
counts, never passwords, session tokens, attachment contents, or confidential payloads.

External delivery is disabled, so there are no provider credentials, webhooks, or retry queues to
protect. If approved later, provider secrets must use the existing environment-secret process.
