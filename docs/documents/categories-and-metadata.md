# Categories and metadata

## Default categories

The first call to `listDocumentCategories` seeds configurable defaults when the organization has no
categories:

| Code                 | Purpose                    | Sensitive | Approval |
| -------------------- | -------------------------- | --------- | -------- |
| `STUDENT_RECORDS`    | General student records    | No        | No       |
| `STUDENT_RESTRICTED` | Restricted student records | Yes       | Yes      |
| `FINANCE`            | Finance documents          | Yes       | Yes      |
| `HR`                 | Employee documents         | Yes       | Yes      |
| `LIBRARY`            | Library records            | No        | No       |
| `TRANSPORTATION`     | Transport records          | No        | No       |
| `FACILITIES`         | Facilities and maintenance | No        | No       |
| `PROCUREMENT`        | Procurement and purchasing | Yes       | Yes      |
| `ACADEMIC`           | Academic documents         | No        | No       |
| `GENERAL`            | General administration     | No        | No       |

Defaults are a starting point, not a hard-coded legal classification. Administrators can edit or
add categories.

## Category fields

- `code`: stable uppercase identifier, unique per organization.
- `nameEn`, `nameAr`: bilingual labels.
- `descriptionEn`, `descriptionAr`: optional descriptions.
- `defaultConfidentiality`: `PUBLIC`, `INTERNAL`, `CONFIDENTIAL`, or `HIGHLY_CONFIDENTIAL`.
- `isSensitive`: requires `documents.confidential.view` to access.
- `requiresApproval`: submitted documents must be reviewed before activation.
- `allowedMimeTypesJson`: optional category-specific format restriction.
- `customFieldsJson`: optional allow-list of metadata keys.
- `accessRoleCodesJson`: optional role-code allow-list. An empty list means any user with document
  view permission and branch access may read the category.
- `isActive`: inactive categories cannot receive new documents.

Custom metadata values are limited to strings (500 characters), numbers, or booleans. Unknown keys
are rejected. This prevents arbitrary JSON from entering the document record.

## Branch scope

Categories are organization-wide. Documents may be organization-wide (`branchId = null`) or
branch-scoped. A branch-scoped document must reference a branch in the same organization that the
actor can access. Category configuration itself is organization-level because a single school
archive uses shared classification.

## Confidentiality

- `PUBLIC` and `INTERNAL` documents are readable with document view permission and branch/association
  access.
- `CONFIDENTIAL` and `HIGHLY_CONFIDENTIAL` documents require `documents.confidential.view`.
- A sensitive category also requires the confidential permission even if a client sends a lower
  confidentiality value.

The server ignores client attempts to lower category sensitivity. The category flag and the
document confidentiality are both checked.| Code | Purpose | Sensitive | Approval |
| --- | --- | --- | --- |
| `STUDENT_RECORDS` | General student records | No | No |
| `STUDENT_RESTRICTED` | Restricted student records | Yes | Yes |
| `GUARDIAN_RECORDS` | Guardian records | Yes | No |
| `STUDENT_AFFAIRS` | Student affairs | No | No |
| `EXAM_RECORDS` | Examination records | No | No |
| `EMPLOYEE_RECORDS` | Employee records | Yes | No |
| `EMPLOYEE_CONFIDENTIAL` | Confidential employee records | Yes | Yes |
| `PAYROLL_RECORDS` | Payroll records | Yes | Yes |
| `FINANCE_RECORDS` | Financial records | Yes | No |
| `PROCUREMENT_RECORDS` | Procurement records | No | No |
| `ASSET_RECORDS` | Asset records | No | No |
| `MAINTENANCE_RECORDS` | Maintenance records | No | No |
| `TRANSPORTATION_RECORDS` | Transportation records | No | No |
| `LIBRARY_RECORDS` | Library records | No | No |
| `COMMUNICATIONS` | Communications | No | No |
| `GENERAL_CORRESPONDENCE` | General correspondence | No | No |
| `POLICIES_PROCEDURES` | Policies and procedures | No | Yes |
| `MEETING_MINUTES` | Meeting minutes | No | No |
