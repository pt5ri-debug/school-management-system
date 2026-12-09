# Reporting, Analytics, and Executive Dashboards

Task 022 adds a centralized, read-only reporting layer over the accepted modules. It does not own
student, finance, HR, procurement, library, transportation, or communication records. Every report
reads through the source module's authorized service or through an allow-listed reporting query.

## Scope

- Executive dashboard with permission-filtered KPI cards and breakdowns.
- Report catalog covering academic, attendance, examination, student affairs, finance, HR,
  payroll, procurement, inventory, assets, maintenance, transportation, library, and
  communications data.
- Custom reports from a fixed allow-list of data sources and fields.
- Saved report definitions with owner and role-based sharing.
- CSV, XLSX, PDF, and printable HTML exports.
- Local report schedules dispatched by an authorized user.
- Data-quality findings and reporting audit history.

## Architecture

- `apps/web/lib/reporting/constants.ts` — permissions, categories, formats, frequencies, limits.
- `apps/web/lib/reporting/catalog.ts` — approved report catalog and runner mapping.
- `apps/web/lib/reporting/sources.ts` — allow-listed custom data sources and fields.
- `apps/web/lib/reporting/reports.ts` — catalog, saved definitions, preferences, runs, audit.
- `apps/web/lib/reporting/module-runner.ts` — calls source module report services.
- `apps/web/lib/reporting/academic-reports.ts` and `exam-reports.ts` — cross-module aggregations.
- `apps/web/lib/reporting/custom.ts` — bounded custom query builder.
- `apps/web/lib/reporting/executive.ts` — permission-aware executive dashboard.
- `apps/web/lib/reporting/export.tsx` — CSV, XLSX, PDF, HTML generation and secure download.
- `apps/web/lib/reporting/schedules.ts` — local schedule creation and dispatch.
- `apps/web/lib/reporting/quality.ts` — read-only data-quality checks.
- `apps/web/components/reporting/reporting-admin-shell.tsx` — bilingual admin interface.
- `apps/web/app/[locale]/admin/reporting/[[...tab]]/page.tsx` — admin route.

## Data boundaries

The reporting layer never writes to source module tables. It writes only to its own saved-report,
preference, schedule, run, and audit tables. It never creates invoices, payments, payroll entries,
marks, attendance records, or employee records.

## Local-first behavior

Reports run against the local SQLite database. Exported files are written under `UPLOAD_DIR/reports`
outside the public web root. No cloud reporting service, external scheduler, or remote analytics
provider is used.
