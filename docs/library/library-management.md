# Library Management (Task 015)

## Scope

The library module is an integrated local-network module. It manages bibliographic catalog records,
physical copies, borrowers, circulation, reservations, incidents, and library charges. It is not a
digital-content platform, an acquisition/procurement system, or an offline-first client.

The module follows the active local-first deployment: one Next.js application, one SQLite database,
and local network access. Cloud and local deployments are separate profiles; no synchronization is
implemented or claimed.

## Tenancy and permissions

A `Library` row belongs to one organization and one branch. Physical copies, borrowers, loans,
reservations, incidents, and charges carry both `organization_id` and `branch_id`. Catalog titles,
authors, publishers, categories, and keywords are organization-wide, while copies are branch-owned.

Every service call resolves the branch through `requireBranch`/`assertBranchAccess`. The API never
accepts organization scope from the client. Cross-branch roles use explicit `UserBranchAccess` or
`allBranches`; no library service checks hard-coded role names.

Permissions are defined under `library.*`:

| Permission                                                | Purpose                                              |
| --------------------------------------------------------- | ---------------------------------------------------- |
| `library.dashboard.view`                                  | View branch library overview                         |
| `library.settings.manage`                                 | Configure library policy and opening hours           |
| `library.catalog.view` / `.manage`                        | Read or edit organization catalog records            |
| `library.copies.view` / `.manage`                         | Read or change physical copy inventory               |
| `library.borrowers.view` / `.manage`                      | Read or manage borrowers                             |
| `library.loans.view` / `.checkout` / `.return` / `.renew` | Circulation                                          |
| `library.reservations.view` / `.manage`                   | Reservation queues                                   |
| `library.incidents.view` / `.manage`                      | Incident investigation and resolution                |
| `library.charges.approve`                                 | Approve, reject, or defer library charges            |
| `library.reports.view` / `.export`                        | Reports and CSV export                               |
| `library.portal.view`                                     | Read-only linked-student library access              |
| `library.inventory.manage`                                | Inventory adjustment permission for future workflows |

The migration grants all library permissions to the existing `ADMIN` role. Administrators can copy
or assign them through the normal role-management screens.

## Data model

| Table                                                                                         | Purpose                                                               |
| --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `libraries`                                                                                   | Branch library configuration and borrowing/charge policy              |
| `library_opening_hours`                                                                       | Per-library opening hours                                             |
| `book_titles`                                                                                 | Organization-wide bibliographic records                               |
| `book_authors`, `book_publishers`, `book_categories`, `book_keywords`                         | Catalog vocabulary                                                    |
| `book_title_authors`, `book_title_publishers`, `book_title_categories`, `book_title_keywords` | Catalog joins                                                         |
| `book_copies`                                                                                 | Physical copies with barcode, accession number, condition, and status |
| `book_copy_status_history`                                                                    | Append-only copy status/condition history                             |
| `library_borrowers`                                                                           | Student or staff borrower registration                                |
| `library_loans`                                                                               | Checkout, due date, return, and renewal count                         |
| `library_loan_renewals`                                                                       | Append-only renewal history                                           |
| `library_reservations`                                                                        | Waiting, ready, fulfilled, cancelled, or expired reservations         |
| `library_incidents`                                                                           | Lost, damaged, overdue, and other incidents                           |
| `library_charges`                                                                             | Pending, approved/invoiced, rejected, deferred, or failed charges     |

All monetary values use integer minor units (`amount_minor`, `overdue_fine_per_day_minor`, and
related fields) and an ISO 4217 currency code. No floating-point money is stored.

## Circulation rules

- A borrower must be active and registered in the selected library.
- Student borrowers must be active students in the branch. Optional active-enrollment enforcement is
  a library setting.
- Staff borrowers must be active users with branch access.
- A library can block borrowers with overdue loans, lost-copy incidents, or open incidents. These are
  settings, not hard-coded policy.
- A copy can have only one active loan. A borrower can have only one active reservation for the same
  title in the same library. Partial unique indexes enforce both rules.
- Checkout and return update the copy status and write status history in one transaction.
- Returns record the returned condition. A return may create an overdue charge according to policy.
- Renewal checks the maximum renewal count and writes an append-only renewal row.

No legal lending age, fine, tax, or replacement-value rule is invented. Administrators configure
loan days, renewal days, borrowing limits, grace days, fine per day, and replacement charges.

## Incidents and finance integration

Incidents support open, investigating, resolved, and waived states. Resolution can withdraw or
restore a copy and can create a library charge. Charges remain `PENDING_APPROVAL` until an authorized
user approves them.

Approval calls `createLibraryChargeInvoice` in the finance service layer. That function:

- requires an active academic year;
- ensures finance configuration exists;
- creates or reuses the `LIBRARY` fee category and `LIBRARY_CHARGE` fee item;
- creates one invoice using the charge id as the idempotency key;
- stores the finance exchange-rate snapshot and base-currency conversion;
- records a finance document event.

The library module never writes invoice rows directly. Staff borrowers without a student record
cannot be invoiced by this bridge; their charges are deferred for manual finance review.

## UI and API

Admin pages: `/{locale}/admin/library` with catalog, copies, borrowers, loans, returns, reservations,
overdue, incidents, inventory, reports, and settings screens.

Linked-student pages: `/{locale}/library` and `/{locale}/library/{studentId}`. These are read-only and
use the same guardian/student link rules as attendance and result visibility.

Admin API: `/api/v1/admin/library/...`. Portal API: `/api/v1/library/me/students...`. Writes require
the session cookie, CSRF header, and same-origin request.

## Reports and export

Reports cover catalog, available copies, borrowed, overdue, reservations, lost, damaged, inventory,
student history, staff history, most borrowed, unused inventory, activity, and charge summary. CSV
exports escape cells to reduce formula-injection risk. Exports contain operational data and must be
stored and shared securely.

## Explicit limitations

- No barcode scanner or RFID integration. Barcodes are text fields; staff can type or paste them.
- No digital content lending, external library protocols, inter-library loans, or acquisition
  orders.
- No depreciation or accounting entries. Finance invoices are the only financial output.
- No offline operation or synchronization between cloud and local deployments.
- No student health data is stored.
- Fine, replacement, tax, and legal lending policies are configuration decisions for the school and
  its advisers, not defaults invented by this module.

## Verification

`apps/web/tests/library/library-workflow.test.ts` covers library configuration, catalog and copy
registration, borrower registration, checkout, return, incident reporting, charge creation, charge
approval, and finance invoice creation. Run it with:

```bash
npm run test -w @sms/web -- tests/library/library-workflow.test.ts
```
