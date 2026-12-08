# Facilities API and Routes

## UI routes

- `/{locale}/admin/facilities` overview
- `/{locale}/admin/facilities/facilities`
- `/{locale}/admin/facilities/components`
- `/{locale}/admin/facilities/availability`
- `/{locale}/admin/facilities/requests`
- `/{locale}/admin/facilities/work-orders`
- `/{locale}/admin/facilities/preventive`
- `/{locale}/admin/facilities/inspections`
- `/{locale}/admin/facilities/teams`
- `/{locale}/admin/facilities/contractors`
- `/{locale}/admin/facilities/warranties`
- `/{locale}/admin/facilities/reports`
- `/{locale}/admin/facilities/settings`
- `/{locale}/admin/maintenance/*` compatibility routes

The UI is bilingual with RTL/LTR support, branch filtering, search, tables, forms, and explicit confirmation before sensitive actions.

## API

All endpoints live under `/api/v1/admin/facilities`.

| Method    | Path                                            | Purpose                                 |
| --------- | ----------------------------------------------- | --------------------------------------- |
| GET       | `/overview`                                     | Dashboard counters and recent records   |
| GET/POST  | `/settings`                                     | Branch maintenance settings             |
| GET/POST  | `/facility-types`, `/categories`, `/priorities` | Configuration catalogs                  |
| GET/POST  | `/facilities`                                   | Facility list and creation              |
| GET/PATCH | `/facilities/:id`                               | Facility detail and update              |
| POST      | `/facilities/:id/components`                    | Add component                           |
| POST      | `/facilities/:id/restrictions`                  | Record restriction                      |
| GET/POST  | `/availability`                                 | Availability list and change            |
| POST      | `/restrictions/:id/clear`                       | Clear restriction                       |
| GET/POST  | `/requests`                                     | Maintenance requests                    |
| POST      | `/requests/:id/actions`                         | Submit, review, approve, reject, cancel |
| POST      | `/requests/:id/work-order`                      | Create work order                       |
| GET/POST  | `/work-orders`                                  | Work orders                             |
| GET       | `/work-orders/:id`                              | Work order detail                       |
| POST      | `/work-orders/:id/actions`                      | State transition                        |
| POST      | `/work-orders/:id/costs`                        | Record cost                             |
| POST      | `/work-orders/:id/materials`                    | Request spare parts                     |
| POST      | `/work-orders/:id/contractor-services`          | Record contractor service               |
| POST      | `/work-orders/:id/documents`                    | Link document                           |
| GET/POST  | `/preventive-plans`                             | Preventive plans                        |
| POST      | `/preventive-plans/generate`                    | Generate due work orders                |
| GET/POST  | `/inspections`                                  | Inspections                             |
| POST      | `/inspections/:id/complete`                     | Complete inspection                     |
| GET/POST  | `/contracts`                                    | Contracts and warranties                |
| GET/POST  | `/teams`                                        | Maintenance teams                       |
| GET       | `/reports`                                      | Reports and CSV export                  |

CSV exports require `maintenance.reports.export` and write an export audit event.
