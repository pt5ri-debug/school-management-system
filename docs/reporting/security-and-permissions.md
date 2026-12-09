# Security and Permissions

## Permission codes

| Code                             | Purpose                                       |
| -------------------------------- | --------------------------------------------- |
| `reporting.dashboard.view`       | View the executive dashboard                  |
| `reporting.academic.view`        | Academic, attendance, and examination reports |
| `reporting.student-affairs.view` | Student affairs reports                       |
| `reporting.finance.view`         | Financial reports                             |
| `reporting.payroll.view`         | Confidential payroll reports                  |
| `reporting.hr.view`              | HR reports                                    |
| `reporting.procurement.view`     | Procurement reports                           |
| `reporting.inventory.view`       | Inventory reports                             |
| `reporting.assets.view`          | Asset reports                                 |
| `reporting.maintenance.view`     | Maintenance reports                           |
| `reporting.transportation.view`  | Transportation reports                        |
| `reporting.library.view`         | Library reports                               |
| `reporting.communications.view`  | Communication reports                         |
| `reporting.custom.create`        | Run a custom report                           |
| `reporting.definitions.save`     | Save, update, and archive definitions         |
| `reporting.schedule.manage`      | Create and dispatch local schedules           |
| `reporting.export`               | Generate and download exports                 |
| `reporting.templates.manage`     | Reserved for report templates                 |
| `reporting.data-quality.view`    | View data-quality findings                    |
| `reporting.audit.view`           | View reporting audit events                   |

Administrators receive all reporting permissions in the migration. Other roles can be granted a
subset; the catalog, dashboard, custom sources, and downloads enforce those category permissions.

## Branch and organization isolation

Every protected read and write resolves branch access from the authenticated session. A supplied
branch identifier is checked with `requireBranch`. Cross-organization identifiers return 404.
Unauthorized branches return 403. Saved reports, schedules, and runs are organization-scoped.

## Confidentiality

- Payroll cards and reports require `reporting.payroll.view`.
- Finance cards and reports require `reporting.finance.view`.
- HR cards and reports require `reporting.hr.view`.
- Sensitive dashboard cards are marked `sensitive` and labeled confidential in the UI.
- General academic reports never include salary, payroll, or confidential evaluation details.
- Shared definitions are visible only to an active role code in the shared list, and only when the
  user already holds the category permission.

## File access

Report files live outside `public/`. Download re-checks organization, branch, category permission,
and `reporting.export` on every request. The stored path is normalized and must remain under the
configured upload root.

## CSRF and origin checks

All unsafe cookie-authenticated reporting routes call `assertSameOrigin` and `assertCsrf`. No
reporting route accepts a client-supplied organization identifier as authorization.
