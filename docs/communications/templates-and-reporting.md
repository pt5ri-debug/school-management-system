# Templates and reporting

## Templates

Templates are organization-wide reusable bilingual messages with code, names, category, English and
Arabic subject/body, declared variables, active state, and creator/updater.

Placeholders use `{{ variable_name }}`. Rendering rejects variables outside the approved list or not
declared by the template. Values are supplied explicitly; the service never invents student,
employee, salary, or legal values. Templates do not generate legally binding contract language.

## Reports

Available reports:

- announcements by branch and by category;
- notifications by category and read/unread status;
- communication requests by status and response time;
- external-delivery states (currently disabled).

Reports are branch-scoped and respect accessible branches. CSV export requires
`communications.report.export` and writes an audit event. Salary, compensation, and confidential HR
evaluation data are not included.

## API

`GET /api/v1/admin/communications/reports?report=...&format=json|csv`,
`GET|POST /api/v1/admin/communications/templates`,
`POST .../templates/:id`, `POST .../templates/render`, `GET .../audit`.
