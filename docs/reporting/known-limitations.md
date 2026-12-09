# Known Limitations

- Reporting is read-only. It does not repair source data.
- There is no cloud scheduler. Due schedules run only when an authorized user calls the local
  dispatch endpoint.
- Only the current user's schedules are dispatched. An administrator cannot impersonate another
  owner's data scope.
- Scheduled delivery does not send email, SMS, or push notifications. It creates a local export and
  a run-history record.
- `ACADEMIC_TERM` scheduling is a fixed 90-day interval, not a calendar-derived term boundary.
- PDF export uses a local Arabic-capable font. If no font is available, PDF generation fails with a
  clear configuration error; CSV, XLSX, and HTML still work.
- PDF tables are capped at 9 columns and 600 rows. CSV/XLSX contain the full report result.
- Custom report filters are exact-match only. Range and free-text filters are not exposed in the
  custom builder.
- Report definitions are archived, not deleted. There is no hard-delete workflow.
- Cross-currency monetary totals are not converted or combined. Source reports keep their currency
  columns; dashboard finance cards use the organization base currency fields maintained by finance.
- No employee-facing reporting portal was added. Future employee self-service must use the existing
  authentication and HR portal boundaries.
- Windows 11 and physical LAN testing remain pending human verification.
