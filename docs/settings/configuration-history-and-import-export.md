# Configuration history and import/export

## History

Every accepted configuration write appends a `configuration_changes` row with:

- Organization and optional branch.
- Scope and scope identifier.
- Setting key.
- Previous and new JSON value.
- Value type.
- Outcome (`APPLIED`, `RESTORED`, `IMPORTED`, or `REJECTED`).
- Optional reason.
- Actor and timestamp.

Sensitive values are stored as a redaction marker, never as a secret. History reads require
`settings.history.view`; branch-scoped actors see only their accessible branch rows.

## Safe restore

A previous value may be restored only when:

- The actor has `settings.restore`.
- The change scope is organization or branch.
- The key belongs to a restorable organization or branch setting.
- The key is not a logo attachment identifier.

Restore applies the previous value through the same validated field mapping, records a new
`RESTORED` history row, and writes an audit event. Translation, numbering, reference-data, and
security policy rows are not restored automatically.

## Export

Export requires `settings.export` and produces JSON with:

- `formatVersion: 1`.
- Organization display and contact settings.
- Accessible branches.
- Accessible numbering schemes, referenced by branch code.
- Accessible reference-data categories and values, referenced by branch code.
- Business translation overrides.

Export excludes internal attachment identifiers, credentials, security policy, employee data,
document contents, and filesystem paths.

## Import

Import requires `settings.import` and is a two-step operation:

1. **Preview** validates the document, resolves branch codes, rejects unknown branches, rejects
   duplicate codes within the file, rejects protected translations, and rejects system reference-data
   overwrites. It returns a change list and a summary.
2. **Apply** repeats the validation and applies all changes in one SQLite transaction. Any failure
   rolls back the whole import.

Import never creates branches. It only updates branches that already exist. It never changes
organization slugs, base currency, or security policy. The import size is limited to 1 MB.

Every import writes configuration-history rows with outcome `IMPORTED` and one audit event.
