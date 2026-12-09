# Dashboard Security and Audit

## Authorization

- Every page resolves the session with `getServerSession()` and redirects unauthenticated users to
  the locale login page.
- Every workspace definition declares one or more permission codes. Access is granted only when the
  server-side context has one of them.
- The owner portal additionally requires `reporting.dashboard.view`, `reporting.finance.view`, `reporting.hr.view`, and all-branch access.
- Global search checks the permission for each result group before querying it. A user without
  `finance.invoice.view` does not receive invoice matches even if the search text matches.
- Branch scope is resolved from the session, never from query parameters alone.

## Confidentiality

- General workspace cards do not expose salary, bank account, medical, or private evaluation data.
- Sensitive cards are hidden unless the user has the source module's sensitive-view permission.
- Search result labels are limited to reference numbers, names, and non-sensitive context.
- The account page shows only the signed-in user's own profile, roles, branch names, and permission
  count.
- Self-service links are filtered by the user's own permissions.

## CSRF and origin

The preference API uses the existing `assertSameOrigin` and `assertCsrf` helpers. Read-only page
navigation uses GET and does not mutate state.

## Audit

`dashboard.preferences.updated` records the actor, organization, branch if applicable, timestamp, and
a summary of the changed preference. Audit details do not contain passwords, session tokens, or
business record contents.

## Logging

Dashboard errors are returned as safe messages. Unexpected errors go through the existing monitoring
error writer. Stack traces and filesystem paths are not returned to the browser.

## Deny-by-default checklist

- Hidden navigation is not treated as authorization.
- Typed URLs are checked on the server.
- Cross-organization branch ids return a safe denial.
- A user cannot gain an owner view by changing a query parameter.
- A user cannot gain a system view through a personal preference.
