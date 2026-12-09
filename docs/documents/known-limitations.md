# Known limitations

- No OCR, full-text search, or content-based classification. Search covers titles, reference,
  description, external reference, and issuing authority.
- No electronic signature. Approval is an authenticated audit event, not a legal signature.
- No external sharing links, email delivery, or cloud synchronization.
- No antivirus scanning in the application. Use local operational scanning.
- No automatic disposal. A user must approve and execute disposal explicitly.
- Retention values are school configuration, not legal advice. The module does not infer statutory
  periods.
- The list service loads up to 500 candidate rows before access filtering. This suits the target
  10–20-user local deployment. A larger archive should push association and confidentiality filters
  into SQL.
- Preview is limited to PDF and image formats. Office documents are downloaded.
- Windows 11 and physical LAN execution are not performed in this environment. See the pull request
  for exact local verification steps.
- The module does not replace existing student-affairs or HR certificate/letter generation. It
  stores their issued documents when linked.
- No payroll or financial transaction logic is added. Documents may reference finance records, but
  the finance module remains authoritative.
