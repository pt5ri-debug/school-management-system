# User management and system administration

Task 008 adds the account-administration module on top of Task 007 authentication and RBAC.

## Scope

- Account categories: SYSTEM_ADMIN, ORG_ADMIN, BRANCH_MANAGER, PRINCIPAL, ADMIN_STAFF, TEACHER,
  ACCOUNTANT, STUDENT_AFFAIRS, LIBRARIAN, STUDENT, GUARDIAN, AUDITOR.
- Account metadata: email, optional username, optional employee number, English/Arabic name,
  category, default branch, required password change, active/locked state, linked person profile.
- Minimal person profiles: staff, teacher, student, guardian, and other identity-linking types.
- Guardian-to-student profile links for future portal authorization.
- Roles, permissions, branch access, sessions, reset tokens, and security audit review.

No academic, attendance, examination, finance, accounting, health, or special-category data is
stored by this module.

## Authorization

- Every route uses `requirePermission`; unsafe routes also require same-origin and CSRF checks.
- Roles are organization-scoped and permissions are explicit codes. Category is not an authorization
  role.
- Actors without `allBranches` are restricted to accounts linked to their branches. Cross-branch
  detail and mutation return 404.
- Anti-escalation checks reject granting permissions or all-branch access the actor does not hold,
  self role/branch changes, and self lock.
- System roles cannot be edited. Custom roles can be copied and deactivated, but not while active
  assignments would be stranded.

## Lifecycle

1. An authorized administrator creates an account with an initial password and, optionally, roles,
   branch access, a default branch, a category, and a profile.
2. Accounts can require a password change at next sign-in. Until changed, protected admin services
   reject the session; the admin layout shows the password-change form.
3. Administrators can activate/deactivate, lock/unlock, revoke sessions, and issue one-time reset
   tokens. Deactivation and locking revoke active sessions.
4. Password reset tokens are returned once and stored only as hashes. Reset sets
   `must_change_password=true` and revokes sessions.

## Admin UI

Locale-prefixed pages:

- `/{locale}/admin` — dashboard counts, users by role/branch, recent accounts, recent actions.
- `/{locale}/admin/users` — search, role/branch/status filters, pagination.
- `/{locale}/admin/users/new` — create account.
- `/{locale}/admin/users/[id]` — profile, status, roles, branch access, sessions, activity.
- `/{locale}/admin/roles` and `/{locale}/admin/roles/[id]` — role list, create, edit, copy, status.
- `/{locale}/admin/permissions` — permission catalog.
- `/{locale}/admin/branch-access` — effective branch access review.
- `/{locale}/admin/sessions` — active sessions and revoke action.
- `/{locale}/admin/audit-log` — searchable administrative audit.
- `/{locale}/admin/profiles` — profile creation and guardian/student linking.

## API surface

The API lives under `/api/v1/admin`. See
[authorization-and-rbac.md](authorization-and-rbac.md) for the route/permission table. Responses never
include password hashes, session tokens, CSRF tokens, or reset-token hashes.

## Known limitations

- No email/SMS delivery; reset tokens must be handed over through a trusted local channel.
- No MFA/SSO or multi-organization identity.
- No separate branch-admin role template; branch scoping applies to any actor without `allBranches`.
- No student/guardian portal authorization yet. Profile links are preparation only.
- No bulk import/export, approval workflow, or field-level permissions.
- Account categories are a fixed list; adding categories requires a schema/validation change.
