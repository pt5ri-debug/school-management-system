# Document management test results

Date: 2026-12-07

## Command

```bash
cd apps/web
NODE_ENV=test npx vitest run tests/documents/document-management.test.ts --reporter=verbose
```

## Result

```
Test Files  1 passed (1)
Tests       13 passed (13)
```

Covered:

1. Default category seeding, sequential references, immutable first version, SHA-256, tag
   normalization.
2. MIME/extension/signature rejection.
3. Version upload, supersede, and restore-as-new-version with hash preservation.
4. Separation of duties, submit, approve, activate, archive, restore, and approval history.
5. Cross-branch list/read isolation, cross-branch association mutation denial, and
   confidential-category denial.
6. Association creation, inaccessible-association hiding, and invalid target rollback.
7. Route-level unauthenticated, cross-branch, unauthorized download, and missing-CSRF behavior;
   download access logging.
8. Retention policy, legal hold, disposal approval, disposal, disposed-document restore denial,
   file removal, and disposed-document integrity exclusion.
9. Integrity scan detects a missing file.
10. Concurrent registrations do not duplicate references.
11. Category administration, category list, export, and confidential download permission denial.
12. Local backup contains document metadata, versions, and the stored file.
13. CSV export neutralizes spreadsheet formulas.

## Regression commands

Run before delivery:

```bash
npm run lint
npm run typecheck
npm run test
npm run build
```

Full suite result:

```
Test Files  34 passed (34)
Tests       236 passed (236)
```

## Not tested here

- Windows 11 execution and physical LAN clients are **NOT TESTED** in this environment.
- No antivirus scan is included in the test run.
- No OCR, external sharing, or cloud synchronization exists to test.
