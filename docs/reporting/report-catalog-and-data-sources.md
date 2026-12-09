# Report Catalog and Custom Data Sources

## Catalog

`REPORT_CATALOG` contains the approved reports. Each entry has a stable key, category, bilingual
title, and a runner. A report is visible only when the user holds the category permission.

Examples:

- `ACADEMIC_ENROLLMENT`, `ACADEMIC_DISTRIBUTION`, `ADMISSION_STATISTICS`, `STUDENT_STATUS`
- `ATTENDANCE_BY_BRANCH`, `ATTENDANCE_BY_GRADE`, `ATTENDANCE_MONTHLY`
- `EXAM_RESULTS`, `SUBJECT_PERFORMANCE`, `GRADE_DISTRIBUTION`, `PASS_FAIL`
- `FINANCE_OUTSTANDING`, `FINANCE_COLLECTIONS`, `FINANCE_REFUNDS`
- `HR_HEADCOUNT`, `HR_CONTRACTS`, `HR_LEAVE`, `HR_ATTENDANCE`
- `PAYROLL_SUMMARY`, `PAYROLL_BY_BRANCH`
- `PROCUREMENT_STATUS`, `STOCK_BALANCE`, `LOW_STOCK`, `ASSET_REGISTER`
- `MAINTENANCE_WORK_ORDERS`, `MAINTENANCE_OVERDUE`
- `TRANSPORT_SUBSCRIPTIONS`, `TRANSPORT_TRIPS`, `LIBRARY_OVERDUE`
- `COMM_ANNOUNCEMENTS`, `COMM_REQUESTS`

## Custom sources

Custom reports are limited to these sources:

| Source                    | Category       | Required permission             |
| ------------------------- | -------------- | ------------------------------- |
| `STUDENTS`                | ACADEMIC       | `reporting.academic.view`       |
| `ENROLLMENTS`             | ACADEMIC       | `reporting.academic.view`       |
| `ATTENDANCE`              | ATTENDANCE     | `reporting.academic.view`       |
| `INVOICES`                | FINANCE        | `reporting.finance.view`        |
| `PAYMENTS`                | FINANCE        | `reporting.finance.view`        |
| `EMPLOYEES`               | HR             | `reporting.hr.view`             |
| `PAYROLL_ENTRIES`         | PAYROLL        | `reporting.payroll.view`        |
| `INVENTORY_STOCK`         | INVENTORY      | `reporting.inventory.view`      |
| `WORK_ORDERS`             | MAINTENANCE    | `reporting.maintenance.view`    |
| `LIBRARY_LOANS`           | LIBRARY        | `reporting.library.view`        |
| `TRANSPORT_SUBSCRIPTIONS` | TRANSPORTATION | `reporting.transportation.view` |
| `ANNOUNCEMENTS`           | COMMUNICATIONS | `reporting.communications.view` |

Every field is explicitly listed with a bilingual label and a type. Unknown sources, columns,
grouping fields, aggregation fields, and sort fields are rejected with HTTP 400. Arbitrary SQL,
Prisma model names, and client-supplied relation paths are never accepted.

## Limits

- Source fetch is bounded to 5,000 rows.
- Page size is bounded to 100.
- A date range is bounded to 730 days.
- Money is read from integer minor units; no current-rate conversion is performed.
