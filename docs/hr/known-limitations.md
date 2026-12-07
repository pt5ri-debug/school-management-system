# Known Limitations

- Payroll, salary, tax, deductions, and accounting are not implemented.
- Contract text is stored as authorized notes or document attachments. The module does not generate
  legally binding contract language.
- Leave entitlements and accrual rules are configuration values. No jurisdiction-specific legal
  rules are assumed.
- Notifications are limited to in-app/report visibility. No email, SMS, or push messaging exists.
- Biometric attendance hardware and device-file import are not implemented.
- Employee self-service depends on an explicit `HrEmployee.userId` link. Unlinked users see a
  not-linked message.
- Reports are operational and limited; they are not a data warehouse.
- Windows 11 and physical LAN testing were not performed in this environment. Verify with a local
  installation using `npm run db:setup`, `npm run build`, and `npm run start`, then exercise the HR
  routes from a LAN client.
- The application assumes one writer instance. SQLite WAL supports concurrent readers and short
  serialized writes, not horizontally scaled writers.
