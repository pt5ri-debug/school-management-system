# Retention and disposal

## Policies

Retention policies are organization-level configuration. A policy defines:

- `code`, `nameEn`, `nameAr`.
- `retentionMonths`: how long the document is retained. `null` means indefinite.
- `reviewMonths`: optional review interval.
- `disposalRequiresApproval`: whether disposal needs a separate approval step.
- `isActive`.

Policies are managed with `documents.retention.manage` and viewed with
`documents.retention.view`. The module does not assume a legal retention period. Schools must set
values from their own records schedule.

## Assignment

`POST .../documents/:id/retention` assigns a policy, retention start date, review date, and legal
hold flag. Assignment is audited. `legalHold = true` prevents disposal.

## Disposal

1. An authorized user records disposal approval with a reason.
2. Legal holds are checked. A held document returns `409`.
3. A second authorized action records disposal with a reason.
4. The document status becomes `CANCELLED`, `disposedAt`/`disposedBy` are set, and the stored file is
   removed.
5. Metadata, versions, retention events, approvals, and audit rows remain.

There is no bulk purge and no automatic disposal job. Disposal must be explicit and authorized.

## Expiry

`expiryDate` is metadata for operational alerts. It does not automatically cancel or dispose a
document. Dashboard and list filters expose upcoming expiry; no email or external notification is
sent.
