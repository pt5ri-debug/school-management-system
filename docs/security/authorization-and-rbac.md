# Authorization and RBAC

## Principles

- Deny by default. Every protected API route calls a permission check before reading or writing.
- Authorization is server-side. Hiding a UI control is not an authorization decision.
- Permission checks use explicit permission codes, not role names. The `administrator` role is a
  convenience bundle; no route checks `role === 'administrator'`.
- Organization scope comes from the authenticated session, never from a client-supplied
  `organizationId`.
- Branch scope is checked against `user_branch_access` or an explicit `users.all_branches` flag.
  `all_branches` still requires the branch to belong to the user's organization.
- Cross-organization lookups return 404. Unauthorized branch access returns 403.

## Permission catalog

The migration seeds these global permission rows:

| Code                       | Module           | Action |
| -------------------------- | ---------------- | ------ |
| `security.user.view`       | security.user    | view   |
| `security.user.create`     | security.user    | create |
| `security.user.update`     | security.user    | update |
| `security.user.deactivate` | security.user    | manage |
| `security.user.manage`     | security.user    | manage |
| `security.role.manage`     | security.role    | manage |
| `security.session.manage`  | security.session | manage |
| `security.audit.view`      | security.audit   | view   |
| `organization.view`        | organization     | view   |
| `branch.view`              | branch           | view   |
| `attachment.view`          | attachment       | view   |
| `attachment.create`        | attachment       | create |

Roles are organization-scoped. `RolePermission` links a role to permissions. `UserRole` uses a
composite `(organization_id, user_id, role_id)` key so a role from another organization cannot be
assigned. `UserBranchAccess` uses composite organization/user and organization/branch foreign keys.

## Initial roles

Bootstrap creates two system roles in the organization:

- `administrator`: every seeded permission, `is_system=true`.
- `staff`: `organization.view`, `branch.view`, and `attachment.view`, `is_system=true`.

System roles cannot be modified through the API. Additional non-system roles can be created with a
subset of the actor's permissions.

## Anti-escalation rules

- A user must hold every permission they grant. Creating or updating a role with a permission the
  actor does not hold returns 403.
- Assigning a role requires the actor to hold every permission in that role.
- `all_branches` can be granted only by an actor who already has `all_branches`.
- A user cannot change their own roles or branch access.
- An administrator cannot deactivate their own account.
- A non-admin cannot call user or role administration routes merely by knowing IDs.
- Input schemas are strict; unexpected fields such as `organizationId` or `passwordHash` are rejected
  rather than mass-assigned.

## Admin endpoints

| Route                                          | Permission                                                  |
| ---------------------------------------------- | ----------------------------------------------------------- |
| `GET/POST /api/v1/admin/users`                 | `security.user.view` / `security.user.create`               |
| `PATCH /api/v1/admin/users/:id`                | `security.user.update` plus deactivate/manage as applicable |
| `POST /api/v1/admin/users/:id/roles`           | `security.user.manage`                                      |
| `POST /api/v1/admin/users/:id/branches`        | `security.user.manage`                                      |
| `POST /api/v1/admin/users/:id/password-reset`  | `security.user.manage`                                      |
| `GET /api/v1/admin/users/:id/sessions`         | `security.session.manage`                                   |
| `POST /api/v1/admin/users/:id/sessions/revoke` | `security.session.manage`                                   |
| `POST /api/v1/admin/sessions/:id/revoke`       | `security.session.manage`                                   |
| `GET/POST /api/v1/admin/roles`                 | `security.role.manage`                                      |
| `PATCH /api/v1/admin/roles/:id`                | `security.role.manage`                                      |
| `GET /api/v1/admin/branches`                   | `branch.view`                                               |
| `GET /api/v1/admin/permissions`                | `security.role.manage`                                      |
| `GET /api/v1/admin/audit`                      | `security.audit.view`                                       |

Every unsafe route additionally requires the CSRF token.

## Not implemented

- Multi-organization users.
- Delegated administration scoped to a branch subset (the data model supports branch access, but
  no separate branch-admin role template is shipped).
- Approval workflows, field-level permissions, or record-level sharing rules.
- Parent/student/teacher authorization rules; those belong to later phases.
