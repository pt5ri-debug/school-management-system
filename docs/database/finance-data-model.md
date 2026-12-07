# Finance Data Model

## Core tables

| Table                                  | Purpose                                                  | Tenant keys                                                 |
| -------------------------------------- | -------------------------------------------------------- | ----------------------------------------------------------- |
| `currency`                             | ISO 4217 currency metadata and minor units.              | Global reference data.                                      |
| `organization_currencies`              | Currencies enabled for an organization.                  | `organization_id`.                                          |
| `exchange_rates`                       | Historical rate snapshots.                               | `organization_id`, optional `branch_id`.                    |
| `finance_configurations`               | Branch finance policy, prefixes, and approval switches.  | `organization_id`, `branch_id`.                             |
| `finance_academic_year_configurations` | Per-year due days, currency, and installment policy.     | `organization_id`, `branch_id`, `academic_year_id`.         |
| `fee_categories`                       | Bilingual fee grouping.                                  | `organization_id`.                                          |
| `fee_items`                            | Bilingual billable item.                                 | `organization_id`, `category_id`.                           |
| `payment_methods`                      | Cash, transfer, card, cheque, other.                     | `organization_id`.                                          |
| `fee_structures`                       | Amount and installment schedule for a target population. | `organization_id`, `branch_id`, `academic_year_id`.         |
| `student_fee_assignments`              | Student-specific structure or custom amount.             | `organization_id`, `branch_id`, `student_id`.               |
| `invoices`                             | Student receivable with transaction and base amounts.    | `organization_id`, `branch_id`, `student_id`.               |
| `invoice_lines`                        | Fee item, quantity, amount, discount, and net amount.    | `organization_id`, `branch_id`, `invoice_id`.               |
| `invoice_installments`                 | Due dates and amounts generated from a structure.        | `organization_id`, `branch_id`, `invoice_id`.               |
| `payments`                             | Receipt, method, currency, idempotency key, and status.  | `organization_id`, `branch_id`, `student_id`.               |
| `payment_allocations`                  | Amount applied to an invoice.                            | `organization_id`, `payment_id`, `invoice_id`.              |
| `discounts`                            | Requested or approved fixed/percentage discount.         | `organization_id`, `branch_id`, `student_id`.               |
| `refunds`                              | Refund request and execution record.                     | `organization_id`, `branch_id`, `student_id`.               |
| `invoice_adjustments`                  | Credit note, debit note, discount, or refund effect.     | `organization_id`, `branch_id`, `student_id`, `invoice_id`. |
| `cashier_sessions`                     | Opening, expected, counted, and difference amounts.      | `organization_id`, `branch_id`, `cashier_id`.               |
| `document_sequences`                   | Per-branch document numbering.                           | `organization_id`, `branch_id`.                             |

## Money columns

Every financial table stores integer minor units. Transaction rows also store the base-currency
equivalent:

- `amount_minor`, `base_amount_minor`
- `total_minor`, `base_total_minor`
- `paid_minor`, `adjustment_minor`, `balance_minor`
- `exchange_rate`, `exchange_rate_snapshot_id`, `base_currency_code`

`exchange_rate` is exact decimal text, not a floating-point column. A document's rate is never
updated after creation.

## Integrity rules

- Composite foreign keys bind branch-owned rows to the same organization and branch.
- `balance_minor = total_minor - adjustment_minor - paid_minor` is checked by the database.
- `paid_minor + adjustment_minor <= total_minor` is checked by the database.
- Payment allocations cannot exceed the payment amount or the invoice balance.
- A student/year/billing-period invoice is unique.
- Document numbers are unique per branch and document type.
- Append-only triggers reject physical deletion of financial records and mutation of posted
  amounts.
- Status transitions are validated in the service layer and recorded in the security audit log.

## Deliberate omissions

- No general-ledger, journal, tax, payroll, or statutory reporting tables.
- No student health or sensitive personal data.
- No accounting rules, grading rules, or jurisdiction-specific fee rules are invented.
- No synchronization, replication, or offline queue tables.
