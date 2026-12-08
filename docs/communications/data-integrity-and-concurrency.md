# Data integrity and concurrency

## Constraints

- Announcement references are unique per organization and branch.
- Request numbers are unique per organization and branch.
- Announcement recipients are unique per organization, announcement, and user.
- Notification dedupe keys are unique per organization, user, and key.
- Event calendar links are unique per organization and calendar event.
- Template codes are unique per organization.
- Settings are unique per organization and branch.
- Audience rows, attachment links, revisions, messages, and status histories use composite
  organization foreign keys.
- Partial unique indexes prevent duplicate recipient and active audience rows.

## Append-only data

SQLite triggers reject updates and deletes for announcement revisions and announcement/request status
history. A trigger rejects deletion of a published announcement. Application workflows expose no
delete operations for established history.

## Transactions

Single Prisma/SQLite transactions cover announcement creation with audiences/revision/attachments/audit,
announcement publication with recipients and notifications, event creation with calendar row and
audiences, event publication and reminder dispatch, request creation with initial message/history,
request actions and history, settings/template changes, and report-export audit.

## Optimistic concurrency

Announcement transitions, event transitions, and request actions condition their update on the
previously read status. If another actor changed the row, the update count is zero and the service
returns `409 concurrent_update`. This prevents duplicate publication, duplicate status history, and
duplicate side effects. Notification inserts also use a deterministic dedupe key and unique index, so a
retry cannot create a second row for the same recipient and source event.

## SQLite

The module keeps the Task 006 decision: one local SQLite database in WAL mode, one application writer,
and short serialized write transactions. It introduces no second database, queue, or replication
mechanism.
