# Notification center and preferences

## Shared notification ledger

Task 021 extends `attendance_notifications` instead of creating a second notification system. It adds
category, priority, source module, entity reference, action URL, expiry state, external-delivery state,
and a dedupe key.

`(organization_id, user_id, dedupe_key)` is unique, so retries cannot duplicate a recipient's
notification. `(organization_id, id)` supports composite organization references.

## Sources

Internal notifications are created for announcement publication/cancellation, event publication and
reminders, communication request assignment/status changes, existing attendance notices, finance
invoice/payment events, HR leave approval/rejection, and maintenance work-order assignment. Source
records still enforce their own authorization when opened.

## User experience

`/[locale]/notifications` provides unread count, category/status filters, search, mark-read,
mark-all-read, archive, archive-read, bilingual content, related-record links, and preferences.

## Preferences

Optional categories can be disabled per user. Safety, security, and system categories are mandatory.
Preferences are scoped by organization and user.

## API

`GET /api/v1/notifications`, `GET .../count`, `GET|POST .../preferences`,
`POST .../read-all`, `POST .../archive-all-read`, `POST .../:id/read`, `POST .../:id/archive`.
