# Role-Based Workspaces

## Access model

Workspace visibility is deny-by-default. A workspace is returned by
`accessibleWidgets(context)` only when the authenticated context has at least one of the permissions
declared for that workspace. The UI hides inaccessible workspaces; the workspace route also checks
the permission set on the server, so a typed URL cannot bypass the rule.

| Workspace                    | Representative permissions                                                                                       |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Student affairs and academic | `student.profile.view`, `enrollment.view`, `student-affairs.record.view`                                         |
| Human resources              | `hr.dashboard.view`, `hr.employee.view`, `hr.contract.manage`                                                    |
| Payroll                      | `payroll.dashboard.view`, `payroll.salary.view`, `payroll.self.view`                                             |
| Finance                      | `finance.dashboard.view`, `finance.invoice.view`, `finance.payment.view`, `finance.report.view`                  |
| Library                      | `library.dashboard.view`, `library.catalog.view`, `library.loans.view`                                           |
| Transportation               | `transportation.dashboard.view`, `transportation.routes.view`, `transportation.trips.view`                       |
| Procurement                  | `procurement.dashboard.view`, `procurement.requisition.view`, `procurement.purchase_order.view`                  |
| Inventory and assets         | `inventory.item.view`, `inventory.stock.view`, `assets.view`                                                     |
| Facilities                   | `facilities.dashboard.view`, `maintenance.request.view`, `maintenance.work_order.view`                           |
| Communications               | `communications.dashboard.view`, `communications.request.view`                                                   |
| Reporting                    | `reporting.dashboard.view`, `reporting.academic.view`, `reporting.finance.view`                                  |
| Documents                    | `documents.dashboard.view`, `documents.document.view`                                                            |
| General administration       | `security.user.view`, `settings.dashboard.view`                                                                  |
| Self-service                 | `hr.self.view`, `payroll.self.view`, `attendance.register.view`                                                  |
| Owner portal                 | `reporting.dashboard.view`, `reporting.finance.view`, `reporting.hr.view` (all required, plus all-branch access) |
| System administration        | `security.user.view`, `monitoring.dashboard.view`, `settings.dashboard.view`, `security.audit.view`              |

The exact list is in `apps/web/lib/dashboard/constants.ts`; this table is descriptive.

## Branch scope

Every workspace service resolves branch scope from the authenticated context. It never trusts a
browser-supplied organization id, branch id, employee id, or department id.

- A user with `allBranches` can request any active branch in the same organization.
- A branch-limited user can request only a branch in `context.branchIds`.
- Invalid or cross-organization branch ids produce a safe 403/404 response.
- The owner portal requires all-branch access.

## Workspace data

Workspace summaries are read-only. Typical cards include:

- student count, active enrollments, pending requests, and attendance exceptions;
- employee headcount, pending leave, contracts nearing expiry, and open evaluations;
- outstanding invoices, cashier state, payments, and refunds;
- active loans, overdue loans, reservations, and incidents;
- active subscriptions, trips, incidents, and fleet status;
- low-stock items, purchase orders, assets, and maintenance work orders;
- unread notifications, document counts, and report availability;
- system health, migrations, backup, storage, and user counts.

Cards are not financial statements. Invoice totals are billed amounts, not cash collected.
Payroll amounts remain payroll-module data and are never displayed to users without payroll
permissions.

## Sensitive cards

Cards that expose confidential commercial, payroll, HR, procurement-cost, or finance information are
marked `sensitive: true`. The workspace page renders them only when the context has one of the
corresponding sensitive-view permissions.

General employee directories and reports do not include salary, bank, medical, or private
evaluation content.

## Navigation

`AdminSidebar` renders permitted navigation groups. It is a client component that receives a
server-filtered list of links and workspace names; it does not fetch data or decide authorization on
the client.

`Breadcrumbs` derives labels from the current path and supports Arabic and English labels for the
dashboard routes. Dynamic UUID segments are abbreviated rather than shown in full.
