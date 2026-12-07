# Finance Permissions

Finance permissions are seeded by `ensureSecurityPermissions` and enforced in both route handlers
and service functions. Hiding a navigation link is not an authorization control.

| Permission                          | Allows                                                          |
| ----------------------------------- | --------------------------------------------------------------- |
| `finance.dashboard.view`            | Open the finance overview.                                      |
| `finance.settings.manage`           | Change branch finance settings and academic-year configuration. |
| `finance.fee_category.manage`       | Create and update fee categories.                               |
| `finance.fee_item.manage`           | Create and update fee items.                                    |
| `finance.payment_method.manage`     | Create and update payment methods.                              |
| `finance.fee_structure.manage`      | Create and update fee structures.                               |
| `finance.student_assignment.manage` | Create and update student fee assignments.                      |
| `finance.invoice.view`              | List, open, and print invoices.                                 |
| `finance.invoice.generate`          | Generate draft invoices.                                        |
| `finance.invoice.issue`             | Issue invoices.                                                 |
| `finance.invoice.cancel`            | Cancel invoices.                                                |
| `finance.payment.view`              | List and print payments.                                        |
| `finance.payment.create`            | Register payments and allocations.                              |
| `finance.payment.reverse`           | Reverse a confirmed payment.                                    |
| `finance.discount.view`             | List and print discounts.                                       |
| `finance.discount.request`          | Request a discount.                                             |
| `finance.discount.approve`          | Approve or reject a discount.                                   |
| `finance.refund.view`               | List and print refunds.                                         |
| `finance.refund.request`            | Request a refund.                                               |
| `finance.refund.approve`            | Approve or reject a refund.                                     |
| `finance.refund.execute`            | Execute an approved refund.                                     |
| `finance.adjustment.view`           | List and print adjustments.                                     |
| `finance.adjustment.request`        | Request an adjustment.                                          |
| `finance.adjustment.approve`        | Approve and apply an adjustment.                                |
| `finance.cashier.manage`            | Open, close, and review cashier sessions.                       |
| `finance.account.view`              | View a student financial account.                               |
| `finance.report.view`               | Run finance reports.                                            |
| `finance.report.export`             | Export finance reports.                                         |
| `finance.portal.view`               | View linked students' read-only finance portal.                 |
| `finance.exchange_rate.manage`      | Manage exchange-rate snapshots.                                 |

## Branch authorization

- `accessibleBranchIds(context)` resolves the actor's branch access. Users with `allBranches` may
  access all branches in their organization.
- Every finance query includes `organizationId` and, where applicable, a branch predicate.
- Cross-branch identifiers are rejected with `403` or `404` rather than silently ignored.
- Cross-organization identifiers are always rejected.

## Separation of duties

The permission model supports separate cashier, accountant, approver, and administrator roles. The
system does not force a particular separation; the school must assign roles so that the same person
does not both request and approve a refund or adjustment when that control is required.
