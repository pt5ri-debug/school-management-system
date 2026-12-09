# Saved Reports and Filters

## Definitions

A saved report stores a bilingual name, category, allow-listed data source, selected columns,
filters, optional grouping and aggregation, sorting, and sharing settings. It never stores SQL.

Owners can run, update, and archive their own definitions. A definition can be shared with role
codes. A non-owner sees a shared definition only when:

1. the definition is active and shared;
2. the user has the category permission for the definition; and
3. at least one of the user's active role codes is in the shared role list.

## Filters

Standard filters are branch, academic year, term, from date, and to date. Branch access is resolved
from the authenticated session and database. A branch identifier supplied by the browser is checked
with `requireBranch` before use. Cross-organization identifiers return 404; unauthorized branches
return 403.

Custom filters are restricted to exact matches on allow-listed source fields. The `from`, `to`, and
`branchId` keys are handled by the scope resolver, not by arbitrary filtering.

## Archiving

Archiving sets `is_active = false`. It does not delete the definition or its historical export
runs. No ordinary workflow physically deletes established definitions or generated reports.
