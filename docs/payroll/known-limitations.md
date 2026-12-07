# Payroll Known Limitations

## Functional

- Payroll frequency is monthly only. Weekly, biweekly, and daily payroll are not implemented.
- Payment batches are preparation records. Payment confirmation and finance ledger posting are not
  implemented.
- No bank-file generation, direct bank integration, or electronic transfer.
- No tax, social insurance, end-of-service benefit, gratuity, or jurisdiction-specific deduction
  engine.
- No payroll advances or loans. The `payroll.advance.manage` permission is reserved.
- No payslip PDF template. Payslips are database snapshots and are displayed in the application.
- No email, SMS, or push notification for payslip availability or contract expiry.
- No biometric attendance device integration. Staff attendance is entered manually or imported
  through an approved local file process when one is added.

## Policy

- Default payroll values are operational examples. Schools must configure their own working days,
  hours, deduction rates, overtime rates, and approval policy.
- The module does not assert legal compliance with labour law. Legal review and approved policy are
  required before production use.
- Overtime is calculated from recorded overtime minutes and the configured rate. It does not infer
  overtime from check-in/check-out times.

## Operational

- One application instance is assumed for writes. SQLite WAL supports concurrent readers and short
  serialized writes, not horizontally scaled writers.
- Windows 11 and physical LAN testing must be performed on the target school laptop. If that testing
  is unavailable in the development environment, it is reported as `NOT TESTED`.
- The payroll page loads branch options, employees, structures, and periods in one page request.
  Large schools may need additional pagination for the employee and period selectors.
- The UI does not include a dedicated payslip detail page; the admin payslip table and employee
  portal show the snapshot totals. A printable template is deferred.

## Security

- Payroll data is protected by RBAC and branch isolation, but the application does not encrypt the
  SQLite database at rest. Disk encryption and Windows account hardening are deployment controls.
- Audit rows record payroll access and exports. They do not replace a full data-loss prevention
  system.
- A user with database-file access can read payroll data outside the application. Protect the
  `SchoolData/` directory with Windows file permissions and backups.
