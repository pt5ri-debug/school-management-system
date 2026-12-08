# School communications overview

## Scope

Task 021 adds a local-first communications module to the existing Next.js application. It covers
organization and branch configuration, bilingual announcements, server-resolved audiences, an
internal notification center, academic-calendar events and reminders, communication requests,
templates, reports, attachments, and audit history.

It does not add email, SMS, WhatsApp, push notifications, real-time sockets, cloud queues, or external
messaging providers. Delivery is stored as internal notifications in the local SQLite database.

## Architecture

- Server code: `apps/web/lib/communications`.
- API: `apps/web/app/api/v1/admin/communications` and `apps/web/app/api/v1/notifications`.
- Admin UI: `apps/web/app/[locale]/admin/communications/[[...tab]]`.
- Notification center: `apps/web/app/[locale]/notifications`.
- Dictionaries: `packages/i18n/src/dictionaries/communications.ts`.

The module reuses `AttendanceNotification` as the single notification ledger instead of creating a
second notification system. `AcademicCalendarEvent` remains the source of event dates; a linked
`CommunicationEvent` adds communications state and audiences.

## Main tables

- `communication_settings`, `announcements`, `announcement_audiences`, `announcement_revisions`,
  `announcement_status_history`, `announcement_attachments`, `announcement_recipients`.
- `communication_events`, `communication_event_audiences`, `communication_event_attachments`.
- `communication_requests`, `communication_request_messages`,
  `communication_request_status_history`, `communication_request_attachments`.
- `communication_templates`, `communication_notification_preferences`.
- extended `attendance_notifications` with category, priority, source, dedupe, expiry, and delivery
  state.

## Access model

Every operation resolves the organization and branch from the authenticated session. The module never
trusts a browser-supplied organization id. Branch-scoped rows use `accessibleBranchIds` or
`requireBranch`; cross-organization reads return 404 and inaccessible branches return 403.

Permissions use `communications.*`. The migration grants all communications permissions to `ADMIN`
and `administrator`, and a self-service subset to staff roles.

## Local deployment

No new environment variable, port, service, or cloud dependency is required. The module uses local
SQLite, local attachment storage, cookie sessions, CSRF checks, and the existing audit table.
