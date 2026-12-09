# Owner Portal

## Purpose

`/{locale}/admin/owner` is a read-only, all-branch view for the school owner or an explicitly
authorized executive. It aggregates existing reporting and module data; it does not create a second
reporting database or a separate owner account type.

## Access

The route requires:

1. an authenticated session;
2. all of `reporting.dashboard.view`, `reporting.finance.view`, and `reporting.hr.view`;
3. `context.allBranches === true`.

A branch-limited user receives a safe access-denied response. The server does not accept an
organization id or branch id from the browser to widen scope.

## Content

The portal renders:

- organization identity and generation timestamp;
- live executive cards grouped by category, such as academic, finance, people, operations, library,
  transportation, and quality;
- an active-student comparison by branch;
- optional data-quality checks when the user has `reporting.data-quality.view`;
- high-priority communications follow-up requests visible in the user's scope;
- published announcements when the user has `communications.announcement.view`;
- explanatory notes about the meaning and limitations of the figures.

## Time range

The owner portal accepts `from` and `to` query parameters. Dates are parsed and bounded by the
existing reporting scope rules. An invalid or excessive range is rejected by the reporting service;
the portal does not invent a default accounting period.

## Financial meaning

The portal shows billed and collected figures already exposed by the finance module. It does not:

- calculate profit, equity, tax, or payroll cost;
- post journal entries;
- create invoices or payments;
- display salary or bank details to ordinary users;
- combine payroll amounts with cash unless the underlying reporting definition explicitly does so.

## Branch comparison

The branch table shows active students by branch. Financial amounts are organization-scoped in the
current reporting model and are not split across branches on this page. A future per-branch finance
view requires an approved allocation rule; the portal must not fabricate one.

## Read-only guarantee

There are no write actions on the owner portal. Every link goes to an existing module route that
performs its own authorization and CSRF checks.
