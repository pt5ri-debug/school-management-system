# Exports and Local Scheduling

## Formats

- CSV: UTF-8 with a BOM so Arabic text opens correctly in common spreadsheet tools.
- XLSX: ExcelJS workbook with an information sheet and a right-to-left data sheet.
- PDF: `@react-pdf/renderer`, A4 landscape, local Arabic-capable font, metadata header, and page
  numbers.
- HTML: printable, right-to-left report page.

## Storage and download

Files are written to `UPLOAD_DIR/reports/<organization>/<branch-or-organization>/<run-id>.<ext>`.
The path is constructed server-side and checked again on download. A file is never served from the
public web root. Download requires `reporting.export` plus the category permission and branch
access of the run.

## Runs

Each export writes a `reporting_runs` row with report key, bilingual name, format, status, scope,
filters, row count, file name, storage path, generator, start time, and completion time. Failures
store a bounded error message and no file path. Runs are visible only inside the organization.

## Scheduling

A schedule stores an owner, optional saved definition, report key, branch, frequency, format,
filters, next run time, last run time, and active flag. Supported frequencies are `DAILY`, `WEEKLY`,
`MONTHLY`, and `ACADEMIC_TERM` (90 days).

There is no cloud scheduler. An authorized user triggers `POST /api/v1/admin/reporting/schedules/dispatch-due`.
The dispatcher claims due schedules with a conditional update on `next_run_at` and `is_active`, so
two concurrent dispatchers cannot generate the same schedule twice. Only the current user's own
schedules are dispatched, preventing an administrator's broader branch scope from being substituted
for another owner's scope.
