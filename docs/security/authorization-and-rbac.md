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

| Code                                   | Module                  | Action                        |
| -------------------------------------- | ----------------------- | ----------------------------- |
| `security.user.view`                   | security.user           | view                          |
| `security.user.create`                 | security.user           | create                        |
| `security.user.update`                 | security.user           | update                        |
| `security.user.deactivate`             | security.user           | manage                        |
| `security.user.manage`                 | security.user           | manage                        |
| `security.user.lock`                   | security.user           | manage                        |
| `security.user.profile`                | security.user           | manage                        |
| `security.role.manage`                 | security.role           | manage                        |
| `security.role.copy`                   | security.role           | manage                        |
| `security.session.manage`              | security.session        | manage                        |
| `security.audit.view`                  | security.audit          | view                          |
| `security.branch.manage`               | security.branch         | manage                        |
| `organization.view`                    | organization            | view                          |
| `branch.view`                          | branch                  | view                          |
| `attachment.view`                      | attachment              | view                          |
| `attachment.create`                    | attachment              | create                        |
| `organization.branch.manage`           | organization.branch     | manage                        |
| `academic.year.*`                      | academic.year           | view, create, update, manage  |
| `academic.term.*`                      | academic.term           | view, create, update, manage  |
| `academic.stage.*`                     | academic.stage          | view, create, update, manage  |
| `academic.grade.*`                     | academic.grade          | view, create, update, manage  |
| `academic.section.*`                   | academic.section        | view, create, update, manage  |
| `academic.classroom.*`                 | academic.classroom      | view, create, update, manage  |
| `academic.calendar.*`                  | academic.calendar       | view, create, update, manage  |
| `academic.settings.manage`             | academic.settings       | manage                        |
| `admission.application.*`              | admission.application   | view, create, update, approve |
| `student.profile.*`                    | student.profile         | view, create, update, manage  |
| `student.document.*`                   | student.document        | view, create, update          |
| `guardian.view`, `guardian.manage`     | guardian                | view, manage                  |
| `enrollment.*`                         | enrollment              | view, create, update          |
| `admission.settings.manage`            | admission.settings      | manage                        |
| `attendance.register.view`             | attendance.register     | view                          |
| `attendance.record.create/update/bulk` | attendance.record       | create, update                |
| `attendance.register.submit`           | attendance.register     | update                        |
| `attendance.register.finalize`         | attendance.register     | approve                       |
| `attendance.register.reopen`           | attendance.register     | approve                       |
| `attendance.exception.record`          | attendance.exception    | create                        |
| `attendance.excuse.submit`             | attendance.excuse       | create                        |
| `attendance.excuse.review`             | attendance.excuse       | update                        |
| `attendance.excuse.approve`            | attendance.excuse       | approve                       |
| `attendance.excuse.reject`             | attendance.excuse       | approve                       |
| `attendance.report.view/export`        | attendance.report       | view, export                  |
| `attendance.settings.manage`           | attendance.settings     | manage                        |
| `attendance.parent.view`               | attendance.parent       | view                          |
| `attendance.notification.view`         | attendance.notification | view                          |
| `organization.manage`                  | organization            | manage                        |
| `organization.currency.manage`         | organization.currency   | manage                        |
| `exam.settings.manage`                 | exam.settings           | manage                        |
| `exam.view`, `exam.manage`             | exam                    | view, manage                  |
| `exam.mark.create/update`              | exam.mark               | create, update                |
| `exam.publish`, `exam.correction`      | exam                    | manage, update                |
| `exam.report.view`                     | exam.report             | view                          |

`academic.*.view` permissions are read-only. Organization-wide academic writes also require
`all_branches`; branch-scoped writes require `UserBranchAccess` to the target branch. The `manage`
action is used for activate/archive operations. `organization.branch.manage` controls branch
create/update, while `security.branch.manage` controls user branch-access administration.

Roles are organization-scoped. `RolePermission` links a role to permissions. `UserRole` uses a
composite `(organization_id, user_id, role_id)` key so a role from another organization cannot be
assigned. `UserBranchAccess` uses composite organization/user and organization/branch foreign keys.

## Initial roles

Bootstrap creates two system roles in the organization:

- `administrator`: every seeded permission, `is_system=true`.
- `staff`: `organization.view`, `branch.view`, `attachment.view`, the academic `*.view`
  permissions, and a narrower attendance set: register view, record create/update/bulk, register
  submit, excuse submit, report view, and notification view. Branch scope still limits what staff
  can see.

System roles cannot be modified through the API. Additional non-system roles can be created with a
subset of the actor's permissions.

## Anti-escalation rules

- A user must hold every permission they grant. Creating or updating a role with a permission the
  actor does not hold returns 403.
- Assigning a role requires the actor to hold every permission in that role.
- `all_branches` can be granted only by an actor who already has `all_branches`.
- A user cannot change their own roles or branch access, cannot lock their own account, and cannot
  change their own all-branch access.
- An administrator cannot deactivate their own account.
- Actors without `allBranches` only see and administer accounts linked to their assigned branches.
  Cross-branch user detail, update, lock, password-reset, session, and profile operations return 404.
- User-list filters, dashboard counts, recent accounts, session lists, and profile lists are scoped
  the same way.
- Profile links must be inside the actor's branch scope and the profile type must match the account
  category.
- A non-admin cannot call user or role administration routes merely by knowing IDs.
- Input schemas are strict; unexpected fields such as `organizationId` or `passwordHash` are rejected
  rather than mass-assigned.

## Admin endpoints

| Route                                                          | Permission                                                                                   |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `GET/POST /api/v1/admin/users`                                 | `security.user.view` / `security.user.create`                                                |
| `GET/PATCH /api/v1/admin/users/:id`                            | `security.user.view` / `security.user.update` plus manage                                    |
| `POST /api/v1/admin/users/:id/roles`                           | `security.user.manage`                                                                       |
| `POST /api/v1/admin/users/:id/branches`                        | `security.user.manage`                                                                       |
| `POST/DELETE /api/v1/admin/users/:id/lock`                     | `security.user.lock`                                                                         |
| `GET /api/v1/admin/users/:id/activity`                         | `security.audit.view`                                                                        |
| `POST /api/v1/admin/users/:id/password-reset`                  | `security.user.manage`                                                                       |
| `GET /api/v1/admin/users/:id/sessions`                         | `security.session.manage`                                                                    |
| `POST /api/v1/admin/users/:id/sessions/revoke`                 | `security.session.manage`                                                                    |
| `POST /api/v1/admin/sessions/:id/revoke`                       | `security.session.manage`                                                                    |
| `GET /api/v1/admin/sessions`                                   | `security.session.manage`                                                                    |
| `GET/POST /api/v1/admin/roles`                                 | `security.role.manage`                                                                       |
| `PATCH /api/v1/admin/roles/:id`                                | `security.role.manage`                                                                       |
| `POST /api/v1/admin/roles/:id/copy`                            | `security.role.copy` and `security.role.manage`                                              |
| `PATCH /api/v1/admin/roles/:id/status`                         | `security.role.manage`                                                                       |
| `GET/POST /api/v1/admin/profiles`                              | `security.user.profile`                                                                      |
| `POST/DELETE /api/v1/admin/profiles/:id/students`              | `security.user.profile`                                                                      |
| `GET /api/v1/admin/dashboard`                                  | `security.user.view`                                                                         |
| `GET /api/v1/admin/branches`                                   | `branch.view`                                                                                |
| `GET /api/v1/admin/permissions`                                | `security.role.manage`                                                                       |
| `GET /api/v1/admin/audit`                                      | `security.audit.view`                                                                        |
| `GET/POST /api/v1/admin/academic/years`                        | `academic.year.view` / `academic.year.create`                                                |
| `PATCH /api/v1/admin/academic/years/:id`                       | `academic.year.update`                                                                       |
| `POST /api/v1/admin/academic/years/:id/activate`               | `academic.year.activate`                                                                     |
| `GET/POST /api/v1/admin/academic/terms`                        | `academic.term.view` / `academic.term.create`                                                |
| `PATCH /api/v1/admin/academic/terms/:id`                       | `academic.term.update`                                                                       |
| `POST /api/v1/admin/academic/terms/:id/archive`                | `academic.term.archive`                                                                      |
| `GET/POST /api/v1/admin/academic/stages`                       | `academic.stage.view` / `academic.stage.create`                                              |
| `PATCH /api/v1/admin/academic/stages/:id`                      | `academic.stage.update`                                                                      |
| `GET/POST /api/v1/admin/academic/grades`                       | `academic.grade.view` / `academic.grade.create`                                              |
| `PATCH /api/v1/admin/academic/grades/:id`                      | `academic.grade.update`                                                                      |
| `GET/POST /api/v1/admin/academic/branches`                     | `branch.view` / `organization.branch.manage`                                                 |
| `PATCH /api/v1/admin/academic/branches/:id`                    | `organization.branch.manage`                                                                 |
| `GET/POST /api/v1/admin/academic/classrooms`                   | `academic.classroom.view` / `academic.classroom.create`                                      |
| `PATCH /api/v1/admin/academic/classrooms/:id`                  | `academic.classroom.update`                                                                  |
| `GET/POST /api/v1/admin/academic/sections`                     | `academic.section.view` / `academic.section.create`                                          |
| `PATCH /api/v1/admin/academic/sections/:id`                    | `academic.section.update`                                                                    |
| `POST /api/v1/admin/academic/sections/:id/archive`             | `academic.section.archive`                                                                   |
| `GET/POST /api/v1/admin/academic/calendar`                     | `academic.calendar.view` / `academic.calendar.create`                                        |
| `PATCH /api/v1/admin/academic/calendar/:id`                    | `academic.calendar.update`                                                                   |
| `POST /api/v1/admin/academic/calendar/:id/archive`             | `academic.calendar.archive`                                                                  |
| `GET/PUT /api/v1/admin/academic/settings`                      | `academic.calendar.view` / `academic.settings.manage`                                        |
| `GET/PATCH /api/v1/admin/academic/organization`                | `organization.view` / `organization.manage`                                                  |
| `GET/PUT /api/v1/admin/configuration/currencies`               | `organization.view` / `organization.currency.manage`                                         |
| `GET/POST /api/v1/admin/exams`                                 | `exam.view` / `exam.manage`                                                                  |
| `GET/PATCH /api/v1/admin/exams/:id`                            | `exam.view` / `exam.manage`                                                                  |
| `POST /api/v1/admin/exams/:id/subjects`                        | `exam.manage`                                                                                |
| `PUT /api/v1/admin/exams/:id/marks`                            | `exam.mark.create` / `exam.mark.update`                                                      |
| `POST /api/v1/admin/exams/:id/publish`                         | `exam.publish`                                                                               |
| `POST /api/v1/admin/exams/:id/close`                           | `exam.publish`                                                                               |
| `POST /api/v1/admin/exams/:id/reopen`                          | `exam.correction`                                                                            |
| `GET /api/v1/admin/exams/:id/results`                          | `exam.report.view`                                                                           |
| `GET/POST /api/v1/admin/exams/settings/subjects`               | `exam.settings.manage`                                                                       |
| `GET/POST /api/v1/admin/exams/settings/grading-scales`         | `exam.settings.manage`                                                                       |
| `POST /api/v1/admin/exams/settings/grading-bands`              | `exam.settings.manage`                                                                       |
| `GET/POST /api/v1/admin/exams/periods`                         | `exam.view` / `exam.period.manage`                                                           |
| `PATCH /api/v1/admin/exams/periods/:id`                        | `exam.period.manage`                                                                         |
| `POST /api/v1/admin/exams/periods/:id/publish`                 | `exam.schedule.publish`                                                                      |
| `POST /api/v1/admin/exams/periods/:id/cancel`                  | `exam.schedule.publish`                                                                      |
| `GET/POST /api/v1/admin/exams/settings/assessment-categories`  | `exam.view` / `exam.category.manage`                                                         |
| `PATCH /api/v1/admin/exams/settings/assessment-categories/:id` | `exam.category.manage`                                                                       |
| `GET /api/v1/admin/exams/schedules`                            | `exam.view`                                                                                  |
| `PATCH /api/v1/admin/exams/schedules/:id`                      | `exam.schedule.manage`; `exam.schedule.exception` for term exceptions                        |
| `POST /api/v1/admin/exams/schedules/:id/cancel`                | `exam.schedule.publish`                                                                      |
| `GET /api/v1/admin/exams/marks-registers`                      | `exam.view`                                                                                  |
| `GET /api/v1/admin/exams/marks-registers/:id`                  | `exam.view`                                                                                  |
| `POST /api/v1/admin/exams/marks-registers/:id/action`          | `exam.mark.submit`, `.review`, `.approve`, or `.reopen` by action; lock uses `.approve`      |
| `GET/POST /api/v1/admin/exams/makeups`                         | `exam.makeup.manage`                                                                         |
| `POST /api/v1/admin/exams/makeups/:id/action`                  | `exam.makeup.manage`                                                                         |
| `GET/POST /api/v1/admin/exams/results`                         | `exam.result.view` / `exam.result.calculate`                                                 |
| `GET /api/v1/admin/exams/results/:id`                          | `exam.result.view`                                                                           |
| `POST /api/v1/admin/exams/results/:id/action`                  | `exam.result.approve`, `.publish`, or `.revoke` by action                                    |
| `GET /api/v1/admin/exams/results/:id/export`                   | `exam.report.export`                                                                         |
| `GET /api/v1/admin/exams/reports`                              | `exam.report.view`                                                                           |
| `GET /api/v1/admin/exams/reports/export`                       | `exam.report.export`                                                                         |
| `GET /api/v1/admin/students/:id/academic-results`              | `exam.result.view`                                                                           |
| `GET /api/v1/me/students/:id/results`                          | authenticated linked parent/student; published batches only                                  |
| `GET/POST /api/v1/admin/admissions`                            | `admission.application.view` / `admission.application.create`                                |
| `GET/PATCH /api/v1/admin/admissions/:id`                       | `admission.application.view` / `admission.application.update`                                |
| `POST /api/v1/admin/admissions/:id/submit`                     | `admission.application.submit`                                                               |
| `POST /api/v1/admin/admissions/:id/review`                     | `admission.application.review`                                                               |
| `POST /api/v1/admin/admissions/:id/approve`                    | `admission.application.approve`                                                              |
| `POST /api/v1/admin/admissions/:id/reject`                     | `admission.application.reject`                                                               |
| `POST /api/v1/admin/admissions/:id/waitlist`                   | `admission.application.review`                                                               |
| `POST /api/v1/admin/admissions/:id/withdraw`                   | `admission.application.withdraw`                                                             |
| `POST /api/v1/admin/admissions/:id/notes`                      | `admission.application.review` or `.update`                                                  |
| `POST /api/v1/admin/admissions/:id/documents`                  | `student.document.upload`                                                                    |
| `PATCH /api/v1/admin/admissions/:id/documents/:doc`            | `student.document.review`                                                                    |
| `GET /api/v1/admin/admissions/:id/documents/:doc/download`     | `student.document.view`                                                                      |
| `GET/POST /api/v1/admin/students`                              | `student.profile.view` / `student.profile.create`                                            |
| `POST /api/v1/admin/students/register`                         | `student.profile.create`, `student.profile.view`, `guardian.manage`, and `enrollment.create` |
| `GET/PATCH /api/v1/admin/students/:id`                         | `student.profile.view` / `student.profile.update`                                            |
| `POST /api/v1/admin/students/:id/status`                       | `student.profile.archive`                                                                    |
| `GET/POST /api/v1/admin/students/:id/guardians`                | `guardian.view` / `guardian.manage`                                                          |
| `DELETE /api/v1/admin/students/:id/guardians/:gid`             | `guardian.manage`                                                                            |
| `GET/POST /api/v1/admin/guardians`                             | `guardian.view` / `guardian.manage`                                                          |
| `GET/PATCH /api/v1/admin/guardians/:id`                        | `guardian.view` / `guardian.manage`                                                          |
| `POST /api/v1/admin/guardians/:id/students`                    | `guardian.manage`                                                                            |
| `GET/POST /api/v1/admin/enrollments`                           | `enrollment.view` / `enrollment.create` or `.readmit`                                        |
| `GET /api/v1/admin/enrollments/:id`                            | `enrollment.view`                                                                            |
| `POST /api/v1/admin/enrollments/:id/transfer`                  | `enrollment.transfer`                                                                        |
| `POST /api/v1/admin/enrollments/:id/withdraw`                  | `enrollment.withdraw`                                                                        |
| `GET/PATCH /api/v1/admin/admission-settings`                   | `admission.settings.manage`                                                                  |
| `GET/POST /api/v1/admin/admission-document-categories`         | `admission.settings.manage`                                                                  |
| `PATCH /api/v1/admin/admission-document-categories/:id`        | `admission.settings.manage`                                                                  |
| `GET/POST /api/v1/admin/attendance/registers`                  | `attendance.register.view` / `attendance.record.create`                                      |
| `GET /api/v1/admin/attendance/registers/:id`                   | `attendance.register.view`                                                                   |
| `PATCH /api/v1/admin/attendance/registers/:id/records/:rid`    | `attendance.record.update`                                                                   |
| `POST /api/v1/admin/attendance/registers/:id/bulk`             | `attendance.record.bulk`                                                                     |
| `POST /api/v1/admin/attendance/registers/:id/submit`           | `attendance.register.submit`                                                                 |
| `POST /api/v1/admin/attendance/registers/:id/finalize`         | `attendance.register.finalize`                                                               |
| `POST /api/v1/admin/attendance/registers/:id/reopen`           | `attendance.register.reopen`                                                                 |
| `GET/POST /api/v1/admin/attendance/excuses`                    | any excuse permission / `attendance.excuse.submit`                                           |
| `GET /api/v1/admin/attendance/excuses/:id`                     | any excuse permission                                                                        |
| `POST /api/v1/admin/attendance/excuses/:id/action`             | any excuse permission                                                                        |
| `GET/PATCH /api/v1/admin/attendance/settings`                  | `attendance.register.view` or `attendance.settings.manage` / `attendance.settings.manage`    |
| `GET /api/v1/admin/attendance/reports`                         | `attendance.report.view`                                                                     |
| `GET /api/v1/admin/attendance/reports/export`                  | `attendance.report.export`                                                                   |
| `GET /api/v1/admin/students/:id/attendance`                    | `attendance.report.view`                                                                     |

Every unsafe route additionally requires the CSRF token and a same-origin check.

Guardian/student self-service routes under `/api/v1/attendance/me` and
`/api/v1/attendance/notifications` use `requireAuth` plus a service-level guardian/student link
check. The account must be a `GUARDIAN` or `STUDENT` profile linked to the requested student.
`attendance.parent.view` and `attendance.notification.view` are seeded for future role policy but are
not required by the current link-based check.

## Not implemented

- Multi-organization users.
- A separate branch-admin role template. Branch scoping is enforced for any actor without
  `allBranches`, but role bundles must be composed by the organization.
- Field-level permissions or record-level sharing rules beyond organization/branch access.
- General parent/student/teacher portal authorization beyond the linked attendance view; Task 010 is
  administrative and Task 012 adds only linked attendance visibility.
- Health, custody, or other special-category field permissions.
