# Procurement Known Limitations

- No finance invoice or payment posting is implemented. A future approved bridge must use the finance module and preserve exchange-rate snapshots.
- No accounting ledger, tax calculation, depreciation, revaluation, or impairment accounting.
- No supplier portal, bid portal, or external messaging.
- Quotation comparison is informational; supplier award is recorded by selecting a quotation.
- Barcode scanning, label printing, and hardware integrations are not implemented.
- Stocktaking records one line per item per session; cycle-count scheduling is not automated.
- Fixed asset audits do not automatically change asset status; variances are reviewed and acted on through explicit maintenance or disposal workflows.
- No background notification scheduler is added. Contract/asset maintenance alerts must be surfaced by reports or a future notification task.
- The UI provides core create/action forms and tables; advanced bulk import, printing layouts, and document templates are deferred.
- Windows 11 and physical LAN testing were not performed in this environment.
- Full repository lint, build, and concurrency/load suites must be run before merge.
