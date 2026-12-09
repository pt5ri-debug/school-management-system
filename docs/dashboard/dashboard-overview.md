# Dashboard and Role-Based Workspaces — Overview

## Purpose

Task 027 turns the authenticated landing page into a permission-aware workspace launcher and adds a
read-only owner portal, a system-administration workspace, global search, and personal dashboard
settings. It does not introduce new business records, financial postings, payroll processing, or
cross-module write shortcuts.

The implementation is local-first and uses the existing Next.js App Router, SQLite database,
session context, RBAC, and module services.

## Routes

| Route                                    | Purpose                                                        | Required access                                                                                        |
| ---------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `/{locale}/admin`                        | Personal dashboard, workspace cards, personalization           | Authenticated user                                                                                     |
| `/{locale}/admin/workspaces/{workspace}` | Role-specific workspace summary                                | Any permission in the workspace definition                                                             |
| `/{locale}/admin/owner`                  | Owner portal across authorized branches                        | `reporting.dashboard.view`, `reporting.finance.view`, and `reporting.hr.view`; all-branch access       |
| `/{locale}/admin/system`                 | System administration summary                                  | `security.user.view`, `monitoring.dashboard.view`, `settings.dashboard.view`, or `security.audit.view` |
| `/{locale}/admin/search`                 | Permission-filtered global search                              | Authenticated user; each result group requires its own permission                                      |
| `/{locale}/admin/account`                | Account summary, self-service links, password change, sign out | Authenticated user                                                                                     |

The workspace route accepts `?branchId=<id>`. A branch id is resolved through the session context;
a client-supplied branch id never grants access.

## Workspaces

Workspace definitions live in `apps/web/lib/dashboard/constants.ts`. Each definition declares its
permissions, bilingual labels, description, shortcuts, and optional pending-item sources.

The initial set covers:

- student affairs and academic records;
- human resources;
- payroll;
- finance;
- library;
- transportation;
- procurement;
- inventory and assets;
- facilities and maintenance;
- communications;
- reporting;
- documents;
- general administration;
- self-service;
- owner portal;
- system administration.

Workspace services in `apps/web/lib/dashboard/workspaces.ts` call existing module services and
aggregate counts. They do not mutate records.

## Data sources

Dashboard values are generated live from source tables at request time. The dashboard does not
create a materialized analytics store. Empty modules show zero or an explicit empty state rather
than fabricated values.

Sensitive cards are marked `sensitive: true`. The workspace page hides them unless the user has one
of the sensitive-view permissions used by the source module.

## Personalization

`UserPreference.dashboardPreferencesJson` stores a versioned JSON object:

```json
{
  "widgets": ["finance", "hr"],
  "order": ["finance", "hr"],
  "defaultBranchId": null
}
```

Rules:

- Unknown widget keys are ignored.
- Widgets the user cannot access are removed before storage.
- A default branch must belong to the user's organization and be in the user's authorized branch
  set unless the user has all-branch access.
- The landing-page preference remains the existing `UserPreference.landingPage` field.
- Invalid JSON falls back to safe defaults.

## Audit

Preference changes write `dashboard.preferences.updated` through the existing audit service. No
passwords, tokens, or sensitive record contents are written to audit details.

## Related documentation

- `docs/dashboard/role-based-workspaces.md`
- `docs/dashboard/owner-portal.md`
- `docs/dashboard/personalization.md`
- `docs/dashboard/security-and-audit.md`
- `docs/dashboard/test-results.md`
- `docs/dashboard/known-limitations.md`
