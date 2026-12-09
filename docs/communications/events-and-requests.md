# Events and communication requests

## Events

`CommunicationEvent` links one-to-one to an existing `AcademicCalendarEvent`. The calendar row owns the
bilingual title, description, and dates. The communications row owns category, location, organizer,
audiences, publication status, and reminder state.

Statuses are `DRAFT`, `PUBLISHED`, `CANCELLED`, and `COMPLETED`. Publishing resolves audiences and
creates internal notifications. A reminder can be configured before the start time and is sent by an
authorized call to `POST /api/v1/admin/communications/events/dispatch-reminders`. The dispatcher sends
only due reminders and records `reminder_sent_at`.

Published event content is not edited. Cancel with a reason or create a replacement event.

## Requests

Requests support parent, student, and staff inquiries. Categories are configurable strings; initial
examples are general, parent inquiry, clarification, appointment, administrative, technical support,
and document inquiry.

Statuses are `SUBMITTED`, `ASSIGNED`, `IN_PROGRESS`, `WAITING_FOR_REQUESTER`, `RESPONDED`, `RESOLVED`,
`CLOSED`, and `CANCELLED`. Explicit transitions prevent ad-hoc writes.

- A requester may create a request only when the branch setting allows parent requests, unless the
  actor has request-management permission.
- A student-linked request requires a staff manager or an authenticated guardian/student relationship.
  The server verifies `guardian_student_links`; a client-supplied student id is not authorization.
- Assignment requires an active department in the request branch or an active user with access to it.
- Responses may be public or internal. Internal notes are hidden from requesters.
- Resolution notes are mandatory.
- Every transition writes status history and an audit event.
- Assignment and status changes notify the assignee or requester where appropriate.

## API

`GET|POST /api/v1/admin/communications/events`, `GET|POST .../events/:id`,
`POST .../events/:id/action`, `POST .../events/dispatch-reminders`,
`GET|POST .../requests`, `GET .../requests/:id`, `POST .../requests/:id/action`.
