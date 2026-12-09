# Migration and data integrity

## Schema changes

Task 024 adds these tables:

- `configuration_changes`
- `numbering_schemes`
- `numbering_issuances`
- `reference_data_categories`
- `reference_data_values`
- `localization_entries`
- `user_preferences`

It adds nullable/defaulted columns to `organizations` for legal identity, supported locales,
regional display, branding, and printing defaults. It adds nullable contact, hours, working days,
language, date format, print header/footer, and logo columns to `branches`. Existing rows remain
valid through defaults.

The migration rebuilds the `organizations` and `branches` tables to add the new columns and check
constraints, copying every existing row. It does not change existing business rows. It seeds the
settings permission rows and grants them to `ADMIN` and `administrator`.

## Integrity rules

- Organization-scoped uniqueness uses a `scopeKey` (`ORG`) and branch-scoped uniqueness uses the
  branch identifier, so codes are unique within their scope rather than globally.
- `numbering_issuances` has a unique constraint on organization, scheme, period, and sequence.
- `localization_entries` is unique by organization, namespace, key, and locale.
- Organization check constraints reject unsupported locale, theme, date/time, calendar,
  number-format, week-start, and printing values. Branch checks reject unsupported locale and date
  format values.
- `user_preferences` is unique by organization and user.
- Foreign keys cover organization, branch, user, and actor relationships.
- Configuration history is append-only through normal application workflows.
- Import applies in one transaction.

## SQLite behavior

The accepted engine remains SQLite with WAL through Prisma 7 and `better-sqlite3`. The module uses
short transactions and the existing `withSqliteRetry` helper. No second database engine is
introduced.

## Verification

The integration test creates a disposable SQLite database, applies every migration, and exercises
organization updates, branch isolation, concurrent numbering allocation, translation protection,
preferences, import rollback, and logo access. Test migrations are never run against school data.
