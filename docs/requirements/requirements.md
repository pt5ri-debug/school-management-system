# Requirements

## 1. Product context

The product is an enterprise-grade bilingual School Management & Student Affairs System. It serves
a school organization that may operate multiple branches and must support Arabic and English users
from the first release. Financial architecture must support multiple currencies, but accounting
workflows are outside Phase 0.

## 2. Audiences in scope for future phases

- Organization administrators.
- Branch administrators.
- Employees (administrative, support, and operational staff).
- Teachers.
- Parents and guardians.
- Students.

These audiences map to future administrator, employee, teacher, parent, and student portals.

Phase 0 does not implement user accounts or role-based access. The audience list defines future
requirements only.

## 3. School stages

The system must support these stages:

1. Kindergarten.
2. Primary.
3. Preparatory.
4. Secondary.

Phase 0 models the stages as a PostgreSQL enum and exposes them in the bilingual overview page.
The policy for assigning stages to branches, grades, or programs is an open decision.

## 4. Business requirements

### BR-1 Multi-branch organization

- One school organization may operate multiple branches.
- Branch business keys (such as branch code) are unique within an organization, not globally.
- Data belonging to one branch must not be readable or writable through another branch.
- Cross-branch roles are a future capability and must be explicitly authorized.

### BR-2 Tenant and branch isolation

- Every tenant-owned record must be traceable to exactly one organization.
- Branch-scoped records must also carry a branch identifier.
- Tenant isolation must be enforced in application logic and reinforced by database structure.
- Authorization must never trust client-supplied organization or branch identifiers.

### BR-3 Bilingual operation

- Arabic and English are supported from day one.
- The layout must support RTL for Arabic and LTR for English.
- User-facing text must be translatable; no hardcoded interface strings in components.
- The default interface locale must be configurable per organization in a future phase.
- Arabic terminology and dialect review is an open content decision.

### BR-4 Multi-currency configuration

- The organization must have a configurable base currency.
- Currency codes must be ISO 4217 alphabetic codes.
- Currency precision and rounding policy must be explicit.
- Future financial transactions must capture immutable exchange-rate snapshots.
- Monetary values must never be stored as floating-point numbers.
- Phase 0 must not implement fees, invoices, payments, journals, ledgers, tax, or accounting rules.

### BR-5 Deployment targets

- The system must support cloud deployment.
- The system must support on-premises/local-network deployment using portable containers and
  environment-based configuration.
- Cloud and local deployments are separate profiles.
- Dual-primary database replication and automatic bidirectional synchronization are out of scope.
- Local-network deployment is not offline-first operation.

### BR-6 Future audiences and modules

The architecture must not block future student, staff, attendance, examination, finance, and portal
modules. It must not implement them in Phase 0.

## 5. Phase 0 scope

Phase 0 delivers the foundation only:

1. npm-workspaces TypeScript monorepo.
2. Minimal Next.js App Router frontend with Arabic/English routing and RTL/LTR layout.
3. Minimal NestJS REST API with health and status endpoints.
4. PostgreSQL and Prisma configuration through environment variables.
5. Minimal schema for `Organization`, `Branch`, `AcademicYear`, `Currency`, and
   `OrganizationCurrency`.
6. Docker Compose for PostgreSQL and application development.
7. Safe environment template and secret hygiene.
8. Architecture, requirements, deployment, data-model, and roadmap documentation.
9. Automated checks: install, lint, typecheck, tests, and build.
10. GitHub Actions with least-privilege permissions.

## 6. Out of scope for Phase 0

- Student admission, enrollment, profiles, guardians, or health data.
- Staff, teacher, or payroll records.
- Attendance.
- Examinations, grades, grading scales, or promotion rules.
- Fees, invoices, payments, scholarships, tax, accounting, ledgers, or journals.
- Exchange-rate tables or financial transactions.
- Parent, student, or teacher portals.
- Authentication, authorization, sessions, roles, or permissions.
- Notifications, file storage, reporting, analytics, or integrations.
- Offline synchronization, replication, or conflict resolution.
- Legal, regulatory, grading, tax, or accounting policy.

## 7. Non-functional requirements

### NFR-1 Security

- Secrets must never be committed, logged, or exposed in responses.
- Configuration must be validated at startup.
- Health/status endpoints must not expose configuration or dependency details.
- CORS must use an explicit allowlist; wildcards are rejected in production.
- CI must use least-privilege permissions.

### NFR-2 Data protection

- Phase 0 must not store student health data or other sensitive personal data.
- Future phases must define retention, consent, access, and residency requirements before storing
  personal data.
- Logs must not contain personal data or credentials.

### NFR-3 Tenant isolation

- Organization and branch scoping must be structural and testable.
- Composite keys must support cross-tenant-safe foreign keys.
- Cross-tenant operations must be rejected by tests.

### NFR-4 Localization

- Both Arabic and English dictionaries must be complete and type-checked.
- RTL and LTR layouts must both render correctly.
- Locale negotiation must fall back safely.
- All user-facing strings must come from dictionaries.

### NFR-5 Financial correctness

- No floating-point money.
- Decimal precision and rounding policy must be explicit.
- Exchange-rate snapshots must be immutable once a transaction is posted.
- Phase 0 must not invent accounting policy.

### NFR-6 Portability and operations

- The same images must support cloud and on-premises profiles.
- Configuration must come from environment variables.
- Migrations must be repeatable and applied before application startup.
- Health endpoints must support container orchestration.
- No unnecessary infrastructure (for example Redis) may be added without a concrete need.

### NFR-7 Maintainability

- Modular monolith, not premature microservices.
- Strict TypeScript.
- Shared validation and domain types.
- Automated formatting, linting, type checking, tests, and builds.
- Documentation must match the implementation.

## 8. Phase 0 acceptance criteria

| ID    | Criterion                                                                           | Evidence                          |
| ----- | ----------------------------------------------------------------------------------- | --------------------------------- |
| AC-01 | Monorepo workspaces exist for web, API, shared, i18n, validation, and docs          | `package.json`, directory tree    |
| AC-02 | Root scripts exist for dev, build, lint, typecheck, test, and format                | Root `package.json`               |
| AC-03 | Next.js app builds and serves Arabic and English routes                             | `npm run build`, generated routes |
| AC-04 | Arabic page renders with `dir="rtl"` and English with `dir="ltr"`                   | Locale layout, dictionary tests   |
| AC-05 | NestJS API builds and serves health/status endpoints                                | `npm run build`, endpoint tests   |
| AC-06 | Prisma schema and migration contain only approved Phase 0 models                    | `schema.prisma`, migration SQL    |
| AC-07 | Organization/branch scoping is enforced by schema constraints and tested            | Integration tests                 |
| AC-08 | No monetary value is stored as floating point                                       | Schema review, money helper tests |
| AC-09 | Docker Compose defines PostgreSQL, migrations, API, and web                         | `docker-compose.yml`              |
| AC-10 | `.env.example` contains placeholders only; `.env` is ignored                        | `.env.example`, `.gitignore`      |
| AC-11 | Documentation covers architecture, requirements, deployment, data model, and phases | `docs/`                           |
| AC-12 | CI runs install, generate, migrate, format, lint, typecheck, test, e2e, and build   | `.github/workflows/ci.yml`        |
| AC-13 | No student/finance/attendance/exam module exists                                    | Scope review                      |
| AC-14 | No secret or real personal data appears in the repository                           | Secret/scan review                |

## 9. Decisions required later

These decisions must be made by the product owner and recorded before the relevant phase is
implemented. The engineering team must not invent them.

1. **Grading and promotion:** grading scales, pass marks, assessment weighting, promotion,
   retention, and transcript rules.
2. **Fees and accounting:** fee structures, discounts, scholarships, refunds, tax treatment,
   revenue recognition, chart of accounts, journal rules, and rounding policy.
3. **Academic calendar:** whether academic years are organization-wide or branch-specific, term
   structure, holidays, and calendar exceptions.
4. **Stage assignment:** whether stages belong to branches, grades, programs, or a combination.
5. **Role model:** role catalogue, separation of duties, organization-wide versus branch-scoped
   roles, delegation, and approval workflows.
6. **Exchange rates:** approved rate sources, capture frequency, manual override policy, audit
   trail, and which transactions require snapshots.
7. **Data protection:** lawful basis, consent, retention, deletion, residency, cross-border access,
   and subject-access procedures.
8. **Arabic content:** dialect/terminology, review workflow, and whether additional locales are
   required.
9. **Deployment:** cloud provider, on-premises hardware, backup objectives, disaster recovery,
   TLS termination, and network access.
10. **Synchronization:** whether any synchronization is ever required, and if so, conflict
    resolution, identity, audit, and data residency rules.
11. **Notifications and integrations:** email/SMS providers, student information integrations, and
    payment gateways.
12. **Reporting:** statutory reports, dashboards, and export formats.

## 10. Assumptions and constraints

- Phase 0 has no production users and no production data.
- PostgreSQL 17 is the supported database major for this phase.
- The system is deployed behind HTTPS in production.
- Arabic and English are the only supported interface locales in Phase 0.
- The organization base currency is configured, not hardcoded.
- No legal or regulatory jurisdiction has been specified; no compliance claims are made.
