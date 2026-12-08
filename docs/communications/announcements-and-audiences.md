# Announcements and audiences

## Lifecycle

Statuses: `DRAFT`, `SUBMITTED`, `APPROVED`, `SCHEDULED`, `PUBLISHED`, `EXPIRED`, `CANCELLED`,
`ARCHIVED`.

- Submitting creates `SUBMITTED` when branch settings require approval; otherwise it becomes `APPROVED`.
- Only approvers may approve or reject. Rejection requires a reason and returns the item to `DRAFT`.
- Publishing resolves the audience and writes recipients and notifications in one transaction.
- Scheduled publication is dispatched by an authorized call to `POST /dispatch-due`.
- Published announcements are immutable. Correction means cancel and reissue.
- Cancellation requires a reason and expires unread/read notifications.
- Expired and cancelled announcements may be archived.

Every transition writes append-only status history and an audit event.

## Audience types

- entire organization, scoped to the branch when the announcement is branch-owned;
- branch, stage, grade, section, HR department, all teachers, all employees, all students, all
  guardians, one user.

The server validates every target against the organization and branch. A branch announcement never
notifies a user without access to that branch. Student and guardian recipients come from active
students, active guardian links, and `canReceiveCommunications`. A guardian linked to multiple
selected students receives one notification without a single-student link.

## Attachments

Attachments use the existing `attachments` table through `announcement_attachments`. Files remain
outside the public web root and are downloaded through authenticated code. Published attachments are
locked against replacement.

## API

`GET|POST /api/v1/admin/communications/announcements`, `GET|POST .../announcements/:id`,
`POST .../announcements/:id/action`, `POST .../announcements/:id/attachments`,
`POST .../dispatch-due`. Unsafe requests require same-origin and CSRF validation.
