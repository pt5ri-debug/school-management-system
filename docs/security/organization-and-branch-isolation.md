# Organization and Branch Isolation

## Organization isolation

- `Organization` is the tenant root.
- Every user has exactly one `organization_id`.
- The authenticated session resolves `organizationId` on the server. API clients cannot choose it.
- User, role, session, branch-access, password-reset, attachment, and audit queries include the
  authenticated organization.
- Composite foreign keys prevent a role, user, branch, session, or reset token from being linked to
  another organization's row.
- Cross-organization object IDs return 404 instead of confirming that the object exists.

## Branch isolation

- `Branch` has a required `organization_id` and `@@unique([organizationId, id])`.
- `UserBranchAccess` uses `(organization_id, user_id)` and `(organization_id, branch_id)` composite
  foreign keys.
- A user with `all_branches=false` can access only branches listed in `user_branch_access`.
- A user with `all_branches=true` can access any branch **in their own organization**. The branch is
  still looked up with the organization filter before access is granted.
- Branch-scoped attachments use `(organization_id, branch_id)` foreign keys.
- Attachment reads with a branch mismatch return 404; branch-access denial returns 403.
- Branch authorization is checked on upload and download, not only in the UI.

## Authorization context

`loadSessionByToken` loads the session and the user's active roles, permissions, and branch rows in
one query. The resulting `AuthContext` contains:

- `user.organizationId` from the database;
- `permissions` as a set of codes;
- `roleCodes` for display and audit only;
- `branchIds`;
- `allBranches`;
- `sessionId` and the CSRF hash.

Services must use this context. They must not trust a client-supplied organization or branch ID for
authorization.

## Test coverage

Security tests cover:

- listing only the current organization's users;
- updating another organization's user (404);
- creating a user with a forged `organizationId` (validation error);
- upload denial for an unauthorized branch;
- download denial across organizations (404) and without permission (403);
- composite foreign-key rejection at the database boundary.

## User-administration branch scope (Task 008)

- An actor with `allBranches=true` sees and administers all accounts in the organization.
- An actor with `allBranches=false` sees only accounts that have branch access or a default branch
  in the actor's `branchIds` set.
- Cross-branch user detail, update, role assignment, branch assignment, lock, password reset,
  session list/revocation, activity, and profile linking return 404. This avoids confirming that an
  account exists in another branch.
- User-list filters, dashboard counts, recent accounts, session lists, and profile lists use the same
  branch scope.
- A branch manager cannot grant `allBranches`, a role containing permissions they lack, or access to
  a branch outside their own set.
- The default branch is a convenience pointer only. It never grants access by itself; effective
  access is `UserBranchAccess` or `allBranches`.
- `PersonProfile` branch access is checked for profile list, profile linking, account creation, and
  account profile changes. A profile outside the actor's branch scope is treated as not found.

## Admission and enrollment branch scope (Task 010)

- Admission applications, students, application documents, enrollments, and enrollment transfers
  carry `branch_id`. Reads start from the authenticated organization and, for non-all-branch actors,
  the accessible branch set.
- `getApplication`, `getStudent`, `getGuardian`, and `getEnrollment` return 404 when the row is
  outside the actor's organization or branch scope.
- Creating an application validates that the branch, academic year, stage, and grade are visible and
  consistent. Approving an application validates the same scope before creating a student.
- Linking a guardian requires both the guardian and student to be visible. A branch-scoped actor
  cannot link a guardian from another branch.
- Enrollment, transfer, and withdrawal re-check the student, section, and target branch. A section
  in another branch is rejected even when the actor holds the enrollment permission.
- Document download checks the application scope and `student.document.view`; it never trusts the
  stored filename as a path.
- Tests cover cross-branch application detail/list exclusion, cross-branch application creation
  rejection, concurrent last-seat approval, and atomic rollback when capacity is exhausted.
