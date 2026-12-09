# Known limitations — Task 024

- Windows 11 and physical LAN testing were not available in this environment. Status: **NOT TESTED**.
- The central module does not replace module-owned settings. Existing admissions, attendance, exams,
  finance, library, transportation, HR, documents, communications, and reporting settings remain in
  their modules.
- Currency and exchange-rate policy remain finance-owned. The central currency page delegates to the
  existing currency service.
- Security policy remains environment-owned and read-only in the browser. Runtime security-policy
  editing is not implemented.
- Backup creation and restore remain in the Windows scripts and operations runbooks. The module shows
  status only and does not trigger a backup.
- Restore is limited to organization and branch display/contact/printing settings. Translation,
  numbering, reference-data, and security policy changes are not auto-restored.
- Import does not create branches or users. It updates existing branch records by code.
- Only Arabic and English are supported. Additional languages require an approved localization
  design.
- Hijri display uses the platform `islamic-umalqura` calendar through `Intl`; it is a display format,
  not a stored dual-calendar date model.
- The application remains a single-writer SQLite deployment. Horizontal multi-writer scaling is not
  supported.
- A full authenticated browser load test on the target Windows laptop was not executed.
