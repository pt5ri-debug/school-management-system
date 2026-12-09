# Dashboard Personalization

## Storage

Dashboard preferences are stored per user and organization in
`UserPreference.dashboardPreferencesJson`. The existing `landingPage` column is reused for the
optional post-login destination.

The JSON payload is versioned by the API response and contains:

- `widgets`: selected workspace keys;
- `order`: display order for selected widgets;
- `defaultBranchId`: optional default branch.

## API

`GET /api/v1/admin/dashboard/preferences` returns the current user's preferences. It requires an
authenticated session.

`POST /api/v1/admin/dashboard/preferences` validates input with Zod, filters unknown or unauthorized
widget keys, validates the branch, upserts the preference row, and records an audit event. It
requires same-origin and CSRF validation through the existing route helpers.

## Validation rules

- Widget keys must be members of `DASHBOARD_WIDGET_KEYS`.
- A user cannot store a widget they cannot access.
- A user cannot store another organization's branch.
- A branch-limited user cannot store a branch outside `context.branchIds`.
- The branch must be active.
- Invalid JSON in an existing row falls back to defaults instead of crashing the page.

## Landing page

The existing settings page can store a landing-page value. The dashboard applies it only when it is
an allowed internal path. It rejects external URLs, protocol-relative URLs, and arbitrary paths.
The destination page still performs its own permission check.

## Reset behavior

Clearing the widget list returns the user to the permission-derived default workspace set. No data
is deleted from business modules.
