# Employee Records and Lifecycle

## Employee identity

`HrEmployee` is the employment record. It stores:

- Employee number, Arabic and English names, contact details, address, and emergency contact.
- Branch, department, job title, employment type, employment status, hire date, probation end,
  contract dates, reporting manager, and work location.
- Qualifications, certifications, teaching specializations, years of experience, previous
  employment, and skills.
- Optional link to a `User` account.

`User` remains the authentication account. Creating or editing an employee does not create a login,
and creating a login does not create an employee. Linking is explicit through `userId`.

## Numbering

Employee numbers are generated from branch HR settings when the client omits them. A composite
unique constraint on `(organization_id, employee_number)` prevents duplicates. Explicit duplicate
numbers return `409 employee_number_exists`.

## Lifecycle

`changeEmployeeStatus` records a status-history row and updates the current employee status in one
transaction. The status history is append-only. Supported statuses come from configured
`HrEmploymentStatus` rows, not hard-coded role names.

Primary employment assignments preserve prior branch, department, job title, grade, manager, and
effective dates. Creating a new primary assignment closes the previous overlapping primary
assignment on the day before the new effective date and then checks for any remaining overlap.

## Notes and confidentiality

Employee notes support a `isConfidential` flag. Confidential notes require
`hr.employee.confidential.view`; they are filtered out of ordinary employee detail responses and
must not appear in general reports or CSV exports.

## Documents

Employee documents store metadata plus an attachment ID. Files stay in `UPLOAD_DIR`, outside the
public web root. Upload and download routes validate organization and branch access, and downloads
write an access event. Original filenames are not used as storage paths.

## UI routes

- `/[locale]/admin/hr/employees`
- `/[locale]/admin/hr/employees/new`
- `/[locale]/admin/hr/employees/[id]`
- `/[locale]/hr` for the employee's own record

## Permissions

`hr.employee.view`, `hr.employee.create`, `hr.employee.update`,
`hr.employee.confidential.view`, `hr.document.view`, and `hr.document.manage`.
