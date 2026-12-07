# Student affairs and records management (Task 011)

## Scope

This module adds the administrative layer around the existing student, guardian, admission, and
enrollment records. It does not replace those records and does not create a second student master.

Implemented workflows:

- consolidated student affairs record and history;
- configurable administrative requests;
- section, grade, branch, and external-school transfers;
- withdrawals with configurable clearance checklists;
- re-admission after a completed withdrawal;
- bilingual official documents with snapshot rendering, reprint, and revocation;
- confidentiality-controlled administrative notes;
- branch-scoped reports and CSV export.

Not implemented:

- finance and accounting workflows;
- automatic finance or library clearance;
- attendance, examinations, grading, payroll, or portals;
- cloud synchronization or offline-first operation;
- student health or other special-category data.

## Data model decisions

- `Student` remains the permanent person-level record. `StudentEnrollment` remains the year and
  section record. Transfers, withdrawals, and re-admissions reference both and never overwrite the
  previous enrollment.
- Request, transfer, withdrawal, re-admission, document, and note tables carry `organization_id`
  and `branch_id`. Services resolve both from the authenticated context and return 404 for
  identifiers outside the actor's organization.
- Status changes use explicit transition maps in `lib/student-affairs/constants.ts`. Status history
  tables are append-only.
- Rejected or cancelled withdrawal and re-admission attempts are retained for audit. A new attempt
  is allowed for the same enrollment or completed withdrawal, but the service rejects a second open
  attempt at the same time.
- Clearance requirements are organization configuration. A withdrawal stores a snapshot of the
  requirement names and required flags at creation time, so later configuration changes do not
  rewrite history.
- Official documents store a JSON snapshot of the source data used to render the PDF. The snapshot,
  document number, type, issue date, issuer, and verification code are protected from updates by a
  database trigger. Only status, reprint count, and revocation metadata may change.
- Administrative notes use `NORMAL`, `RESTRICTED`, and `CONFIDENTIAL`. Non-normal notes require
  `student-affairs.confidential.view`. Reports never include note content.

## Permissions

| Permission                            | Purpose                                          |
| ------------------------------------- | ------------------------------------------------ |
| `student-affairs.record.view`         | Open the consolidated record and list screens.   |
| `student-affairs.confidential.view`   | Read restricted and confidential notes.          |
| `student-affairs.request.view`        | Read requests and status history.                |
| `student-affairs.request.create`      | Create and submit requests.                      |
| `student-affairs.request.review`      | Review, assign, and return requests.             |
| `student-affairs.request.approve`     | Approve and complete requests.                   |
| `student-affairs.request.reject`      | Reject requests with a mandatory reason.         |
| `student-affairs.transfer.manage`     | Create and complete transfers.                   |
| `student-affairs.withdrawal.manage`   | Create withdrawals and update clearance items.   |
| `student-affairs.readmission.approve` | Create and complete re-admissions.               |
| `student-affairs.document.issue`      | Issue, reprint, and download official documents. |
| `student-affairs.document.revoke`     | Revoke issued documents.                         |
| `student-affairs.note.view`           | Read non-confidential notes.                     |
| `student-affairs.note.manage`         | Create, update, and archive notes.               |
| `student-affairs.report.view`         | Read aggregate reports.                          |
| `student-affairs.report.export`       | Export aggregate reports as CSV.                 |
| `student-affairs.settings.manage`     | Manage request types, clearance, and templates.  |

Permission codes are lowercase because the existing permission trigger rejects uppercase codes.
The module name is `student-affairs.*`, not camelCase.

## API

Read routes:

- `GET /api/v1/admin/student-affairs/records`
- `GET /api/v1/admin/student-affairs/records/{studentId}`
- `GET /api/v1/admin/student-affairs/requests`
- `GET /api/v1/admin/student-affairs/requests/{id}`
- `GET /api/v1/admin/student-affairs/transfers`
- `GET /api/v1/admin/student-affairs/withdrawals`
- `GET /api/v1/admin/student-affairs/readmissions`
- `GET /api/v1/admin/student-affairs/certificates`
- `GET /api/v1/admin/student-affairs/certificates/{id}/pdf`
- `GET /api/v1/admin/student-affairs/notes`
- `GET /api/v1/admin/student-affairs/reports/overview`

Write routes use CSRF and same-origin checks:

- `POST /api/v1/admin/student-affairs/requests`
- `POST /api/v1/admin/student-affairs/requests/{id}/transition`
- `POST /api/v1/admin/student-affairs/transfers`
- `POST /api/v1/admin/student-affairs/transfers/{id}/action`
- `POST /api/v1/admin/student-affairs/withdrawals`
- `PATCH /api/v1/admin/student-affairs/withdrawals/{id}/clearance`
- `POST /api/v1/admin/student-affairs/withdrawals/{id}/action`
- `POST /api/v1/admin/student-affairs/readmissions`
- `POST /api/v1/admin/student-affairs/readmissions/{id}/action`
- `POST /api/v1/admin/student-affairs/certificates`
- `POST /api/v1/admin/student-affairs/certificates/{id}/pdf` (reprint)
- `POST /api/v1/admin/student-affairs/certificates/{id}/revoke`
- `POST /api/v1/admin/student-affairs/notes`
- `PATCH /api/v1/admin/student-affairs/notes/{id}`

## Local network boundary

The module runs inside the school's local network deployment. Local network access is not offline
synchronization. There is no bidirectional replication, conflict resolution, or cloud mirror in this
phase.
