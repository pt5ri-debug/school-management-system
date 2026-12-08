# Known limitations

## Delivery

- Only internal, database-backed notifications are implemented.
- Email, SMS, WhatsApp, push notifications, and external webhooks are not implemented.
- There is no background worker. Scheduled announcements and event reminders are published or sent
  only when an authorized user or local scheduler calls the dispatch endpoints.
- There is no real-time update channel. Users refresh the notification center to see new items.

## Portal

- The global notification center is available to authenticated users.
- A dedicated parent/student communications portal page is not added in this task. Parents and students
  use the notification center and existing portal modules. A future task can add a read-only
  communications page if the portal design is approved.
- Direct employee-to-employee messaging is intentionally disabled in settings and not implemented.

## Content and templates

- The system does not generate legal text, salary figures, or official statements.
- Templates support simple variable substitution only. There are no rich-text blocks, generated
  attachments, digital signatures, or PDF rendering.
- Read receipts are stored per recipient; delivery-provider receipts do not exist.

## Operations

- No background email or SMS retry queue exists.
- No external delivery failure log exists beyond the disabled `external_state` field.
- Windows 11 and physical LAN behavior are **NOT TESTED** in this environment.

## Reporting

- CSV export is implemented. There is no PDF, Excel, or scheduled report delivery.
- Reports are bounded by accessible branch scope and do not include confidential HR or payroll values.

## Deferred design decisions

External delivery, employee direct messaging, parent portal communications pages, PDF letter
generation, and scheduled background dispatch require separate approved tasks.
