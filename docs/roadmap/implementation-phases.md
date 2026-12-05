# Implementation Phases

## 1. Phase discipline

The system is delivered one phase at a time. Each phase has a bounded scope, explicit exit criteria,
and a review gate. A later phase must not be started because it is convenient or because some files
already exist. Phase 1 requires explicit user approval.

Phase 0 is a foundation. It is not a partially working school system, and it must not be presented
as one.

## 2. Phase 0 — Foundation (implemented)

### 2.1 Objectives

- Establish a maintainable TypeScript monorepo.
- Establish tenant and branch boundaries.
- Establish bilingual Arabic/English infrastructure and RTL/LTR layout support.
- Establish multi-currency configuration foundations without accounting workflows.
- Establish portable deployment foundations for cloud and on-premises profiles.
- Establish automated quality gates and honest documentation.

### 2.2 Delivered artifacts

| Area          | Artifact                                                                                                                                   |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Workspace     | Root `package.json` with npm workspaces and root scripts                                                                                   |
| Frontend      | `apps/web` Next.js 16 App Router app with `[locale]` routing, RTL/LTR layout, Arabic/English dictionaries, overview page, web health route |
| Backend       | `apps/api` NestJS 12 ESM API with Zod-validated environment, Prisma 7 adapter, health/readiness/status endpoints                           |
| Shared domain | `packages/shared` school stages, currency types, BigInt money helpers, tenant scope types, health types                                    |
| Localization  | `packages/i18n` Arabic/English dictionaries, locale negotiation, direction and path helpers                                                |
| Validation    | `packages/validation` Zod schemas for locale, ISO 4217, decimals, UUID scope, PostgreSQL URLs                                              |
| Database      | Prisma schema, initial migration, composite tenant keys, check constraints                                                                 |
| Containers    | Multi-stage API and web Dockerfiles, Compose stack with PostgreSQL, migrations, API, web                                                   |
| CI            | GitHub Actions install/generate/migrate/format/lint/typecheck/test/e2e/build with `contents: read`                                         |
| Docs          | README, AGENTS.md, architecture, requirements, deployment strategy, data-model decisions, this roadmap                                     |

### 2.3 Explicitly not delivered

- Authentication, sessions, roles, or authorization.
- Student, guardian, staff, attendance, examination, finance, accounting, payroll, or portal
  modules.
- Exchange-rate or financial transaction tables.
- PostgreSQL row-level security.
- Redis, queues, caches, file storage, notifications, reporting, or integrations.
- Offline synchronization, replication, dual-primary failover, or conflict resolution.
- Legal, grading, tax, or accounting policy.

### 2.4 Exit criteria

Phase 0 is complete when:

1. The repository installs with `npm ci` from the committed lockfile.
2. Shared packages build.
3. The Prisma client generates and the initial migration applies to an empty PostgreSQL 17 database.
4. Lint, typecheck, unit tests, API integration tests, and builds pass locally.
5. The API serves `/health/live`, `/health/ready`, and `/api/v1/status`.
6. The web app serves `/ar` and `/en` with correct `lang` and `dir`.
7. Organization/branch uniqueness and scoping tests pass.
8. The Compose stack is defined and the images build.
9. Documentation matches the implementation and claims no unimplemented capability.
10. The Phase 0 diff contains no secrets, real personal data, or generated build output.

### 2.5 Verification commands

```bash
npm ci
npm run prisma:generate
npm run prisma:migrate:deploy
npm run format:check
npm run lint
npm run typecheck
npm run test
npm run test:e2e
npm run build
docker compose build
```

`npm run test:e2e` and `prisma migrate deploy` require a running PostgreSQL 17 instance and a
`DATABASE_URL`. The Compose stack provides one.

### 2.6 Phase 0 decisions recorded

- Organization and branch identifiers are part of the schema.
- Branch codes are unique per organization, not globally.
- Composite `(organization_id, id)` keys enable future cross-tenant-safe foreign keys.
- Arabic is the current fallback locale; organizations will configure their own default later.
- Currency is organization-level; base currency, precision, and rounding are explicit settings.
- Money is fixed-point; no floating-point amounts.
- Exchange-rate snapshots are a future transaction concern, not a Phase 0 table.
- Cloud and on-premises deployments are separate profiles; synchronization is not implemented.
- Redis is omitted because Phase 0 has no concrete need.

## 3. Phase 1 — Identity and administration (not started)

Proposed scope, subject to approval:

- User identities and authentication.
- Organization memberships.
- Roles, permissions, and branch-scoped role assignments.
- Authorization guards and cross-branch access tests.
- Organization and branch administration endpoints and screens.
- Academic year administration.
- Controlled ISO 4217 reference-data seeding.
- Audit logging for administrative actions.
- Basic rate limiting and session security.

Entry criteria:

- Phase 0 merged and approved.
- Role catalogue and separation-of-duties decisions approved.
- Authentication mechanism and session strategy approved.
- Audit and retention requirements approved.

Exit criteria:

- A user cannot access another organization's data.
- A branch-scoped user cannot access another branch's data.
- Administrative actions are audited without storing secrets or sensitive payloads.
- Authorization tests cover allowed and rejected paths.
- No Phase 2 business module is included.

## 4. Phase 2 — Students, guardians, and staff (provisional)

Proposed scope:

- Student registration and enrollment.
- Guardians and relationships.
- Staff and teacher records.
- Branch/grade/section structure as approved.
- Document and consent handling as approved.
- Data classification and privacy controls.

Gate: student data model, privacy impact assessment, retention policy, and enrollment rules must be
approved first.

## 5. Phase 3 — Attendance (provisional)

Proposed scope:

- Attendance policies and calendars.
- Daily/period attendance capture.
- Absence reasons and approvals.
- Attendance reporting for authorized audiences.

Gate: attendance policy, calendar ownership, correction/approval workflow, and notification rules
must be approved first.

## 6. Phase 4 — Examinations and grading (provisional)

Proposed scope:

- Assessment structures.
- Marks entry and review.
- Grading scales and result calculation.
- Report cards and transcripts.

Gate: grading scales, weighting, pass/promotion rules, moderation, and appeals must be approved.
Engineering must not invent these rules.

## 7. Phase 5 — Finance and accounting (provisional)

Proposed scope:

- Fee structures and billing.
- Payments, receipts, discounts, scholarships, and refunds.
- Multi-currency transactions with immutable exchange-rate snapshots.
- Chart of accounts, journals, and ledger postings as approved.
- Tax treatment as approved.
- Financial reporting and reconciliation.

Gate: accounting policies, tax rules, revenue recognition, rounding, chart of accounts, approval
workflow, and audit requirements must be approved. No finance code may be written before these
decisions.

## 8. Phase 6 — Parent and student portals (provisional)

Proposed scope:

- Parent/guardian access to authorized student information.
- Student access to schedules, attendance, results, and statements as approved.
- Notification preferences.
- Consent and privacy controls.

Gate: authorization model, data-sharing policy, consent, and portal security review must be
approved.

## 9. Phase 7 — Reporting, integrations, and deployment hardening (provisional)

Proposed scope:

- Operational and statutory reporting.
- Export formats.
- Approved third-party integrations.
- Monitoring, alerting, backup automation, and disaster recovery.
- Deployment hardening and release automation.
- Synchronization only if separately designed and approved.

Gate: reporting requirements, integration contracts, data residency, backup/RTO/RPO, and security
review must be approved. Synchronization is not implied by this phase.

## 10. Cross-phase gates

Every phase must pass:

1. **Scope review** — no unapproved modules or policy.
2. **Architecture review** — module boundaries and data model.
3. **Security review** — secrets, authorization, tenant isolation, input validation.
4. **Data protection review** — personal data classification, retention, consent, residency.
5. **Localization review** — Arabic and English completeness, RTL rendering, terminology.
6. **Database review** — migration safety, indexes, constraints, rollback/expand-contract plan.
7. **Testing review** — unit, integration, authorization, and tenant-isolation coverage.
8. **Documentation review** — docs match implementation and claims are honest.
9. **Deployment review** — health checks, configuration, backups, and operational readiness.

## 11. Change control

- Do not merge a phase without explicit human approval.
- Do not start the next phase from an unmerged phase branch unless explicitly instructed.
- Do not silently expand a phase because a related feature is convenient.
- Record newly discovered decisions in `docs/requirements/requirements.md` before implementing
  them.
- If a requirement is ambiguous or legally sensitive, stop and ask rather than inventing a rule.
