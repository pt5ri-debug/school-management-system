# API and UI routes

## API

All routes are under `/api/v1/admin/documents` and require a session. Mutations require same-origin
and CSRF validation.

| Method | Path                                         | Purpose                                     |
| ------ | -------------------------------------------- | ------------------------------------------- |
| GET    | `/dashboard`                                 | Counts, pending approvals, expiring, recent |
| GET    | `/documents`                                 | Paginated register                          |
| POST   | `/documents`                                 | Register with `metadata` + `file`           |
| POST   | `/documents/bulk`                            | Bulk register up to 20 files                |
| GET    | `/documents/:id`                             | Detail with versions and associations       |
| PATCH  | `/documents/:id`                             | Edit metadata                               |
| GET    | `/documents/:id/versions`                    | Version history                             |
| POST   | `/documents/:id/versions`                    | Upload new version                          |
| POST   | `/documents/:id/versions/:versionId/restore` | Restore as new version                      |
| POST   | `/documents/:id/submit`                      | Submit for review                           |
| POST   | `/documents/:id/review`                      | `APPROVE`, `REJECT`, or `RETURN`            |
| POST   | `/documents/:id/activate`                    | Activate approved document                  |
| POST   | `/documents/:id/archive`                     | Archive                                     |
| POST   | `/documents/:id/restore`                     | Restore archived document                   |
| POST   | `/documents/:id/retention`                   | Assign policy and hold                      |
| POST   | `/documents/:id/disposal/approve`            | Record disposal approval                    |
| POST   | `/documents/:id/disposal/execute`            | Record disposal and remove file             |
| POST   | `/documents/:id/associations`                | Link a record                               |
| DELETE | `/documents/:id/associations/:associationId` | Unlink                                      |
| GET    | `/documents/:id/file`                        | Download; `versionId`, `mode=preview`       |
| GET    | `/categories`                                | List; `includeInactive=true`                |
| POST   | `/categories`                                | Create                                      |
| GET    | `/categories/:id`                            | Detail                                      |
| PATCH  | `/categories/:id`                            | Update                                      |
| GET    | `/settings`                                  | Organization settings                       |
| POST   | `/settings`                                  | Save settings                               |
| GET    | `/branches`                                  | Accessible branch options                   |
| GET    | `/retention-policies`                        | List policies                               |
| POST   | `/retention-policies`                        | Create policy                               |
| PATCH  | `/retention-policies/:id`                    | Update policy                               |
| GET    | `/retention-events`                          | Retention event history                     |
| GET    | `/audit`                                     | Audit and access history                    |
| GET    | `/integrity`                                 | Missing-file and hash scan                  |
| GET    | `/export`                                    | CSV register export                         |

## UI

| Route                                  | Purpose                                   |
| -------------------------------------- | ----------------------------------------- |
| `/{locale}/admin/documents`            | Overview                                  |
| `/{locale}/admin/documents/register`   | Register list and filters                 |
| `/{locale}/admin/documents/new`        | Registration form                         |
| `/{locale}/admin/documents/[id]`       | Detail, versions, associations, lifecycle |
| `/{locale}/admin/documents/categories` | Category list and creation                |
| `/{locale}/admin/documents/settings`   | Organization settings                     |
| `/{locale}/admin/documents/retention`  | Policies                                  |
| `/{locale}/admin/documents/audit`      | Audit and access history                  |

The UI is bilingual and follows the existing admin shell. It shows server-confirmed success only
after the response resolves. Sensitive actions use confirmation prompts. The shell does not render
if the user lacks every document permission.

## Error mapping

- `400`: invalid input, metadata, date, or state request.
- `401`: no session.
- `403`: permission, CSRF, separation of duties, or branch access denial where the branch is known.
- `404`: unknown or cross-organization/cross-branch record.
- `409`: invalid status transition, duplicate reference, or legal hold.
- `413`: file too large.
- `415`: unsupported or mismatched file type.
