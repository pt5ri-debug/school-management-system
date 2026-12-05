# Architecture

## 1. Purpose and scope

This document describes the Phase 0 foundation of the School Management & Student Affairs System.
It covers the monorepo structure, runtime topology, tenancy boundaries, localization, currency
foundations, health checks, configuration, security baseline, and testing approach.

Phase 0 deliberately does **not** implement student records, attendance, examinations, finance,
accounting, payroll, portals, or synchronization. Those modules are described only as future
boundaries.

## 2. Architectural principles

1. **Modular monolith first.** A single NestJS API and a single Next.js application are easier to
   operate, secure, and reason about than premature microservices. Module boundaries are enforced in
   code and can be extracted later if justified.
2. **One phase at a time.** Foundation decisions are made now; business rules are deferred until
   they are approved by the product owner.
3. **Tenant isolation is structural.** Organization and branch identifiers are part of the data
   model, not an afterthought. Composite keys are designed so future foreign keys can prevent
   cross-tenant references at the database level.
4. **Bilingual from day one.** Arabic and English are first-class. Layout direction is driven by the
   active locale, and user-facing strings live in shared dictionaries.
5. **Money is exact.** Monetary values are fixed-point decimals. Floating-point values are never
   acceptable for money.
6. **Deployment portability.** The same container images support cloud and on-premises profiles.
   Environment-specific behavior comes from configuration, not code forks.
7. **No unsupported claims.** The system does not claim offline operation, synchronization, or
   business capabilities that are not implemented.

## 3. Monorepo layout

```text
.
├── apps
│   ├── api
│   │   ├── prisma
│   │   │   ├── schema.prisma
│   │   │   └── migrations/
│   │   ├── src
│   │   │   ├── config/          # Zod environment validation, CORS parsing
│   │   │   ├── health/          # liveness, readiness, status service
│   │   │   ├── prisma/          # Prisma 7 client + adapter
│   │   │   ├── status/          # /api/v1/status controller
│   │   │   ├── app.module.ts
│   │   │   └── main.ts
│   │   └── test/                # PostgreSQL-backed integration tests
│   └── web
│       ├── app
│       │   ├── [locale]/        # locale-aware root layout and overview page
│       │   └── api/health/      # web health route
│       ├── components/
│       ├── lib/
│       ├── proxy.ts             # locale negotiation (Next.js 16 proxy convention)
│       └── tests/
├── packages
│   ├── i18n
│   ├── shared
│   └── validation
├── docs
├── docker-compose.yml
└── .github/workflows/ci.yml
```

### 3.1 Workspace dependency rules

```text
apps/web  ──> @sms/i18n, @sms/shared
apps/api  ──> @sms/shared, @sms/validation
@sms/i18n ──> @sms/shared (types only)
@sms/shared, @sms/validation ──> no application dependencies
```

- `@sms/shared` contains framework-agnostic types and pure helpers.
- `@sms/i18n` contains dictionaries and locale helpers. It does not import Next.js or React.
- `@sms/validation` contains reusable Zod schemas. It does not import NestJS or Prisma.
- Shared packages compile to CommonJS so they can be consumed by the ESM API and the bundler-based
  web app without conditional builds.
- The API is native ESM because NestJS 12 is ESM-only. Its relative imports use `.js` extensions.

## 4. Runtime topology

```mermaid
flowchart LR
  B[Browser] -->|HTTP| W[Next.js 16 web]
  W -->|REST + CORS| A[NestJS 12 API]
  A --> P[Prisma 7 client]
  P -->|TCP 5432| D[(PostgreSQL 17)]
  W -.->|dictionaries| I[@sms/i18n]
  A -.->|domain types| S[@sms/shared]
  A -.->|Zod schemas| V[@sms/validation]
```

The web app is stateless. The API is stateless. PostgreSQL is the only stateful dependency.
No Redis, message broker, or external identity provider is part of Phase 0.

## 5. Frontend architecture

### 5.1 Routing and locale negotiation

All user-facing pages live under `app/[locale]`. The root layout is inside the dynamic segment and
sets:

- `<html lang="ar" dir="rtl">` for Arabic.
- `<html lang="en" dir="ltr">` for English.

`proxy.ts` (Next.js 16's replacement for `middleware.ts`) performs request-time locale negotiation:

1. If the path already starts with a supported locale, continue and refresh the locale cookie.
2. Otherwise, read the `sms_locale` cookie.
3. If the cookie is absent or invalid, negotiate from `Accept-Language`.
4. Fall back to Arabic (`ar`).
5. Redirect to `/{locale}{path}`.

The locale list, direction mapping, dictionaries, and `Accept-Language` parser are unit-tested in
`@sms/i18n`.

### 5.2 Rendering and data fetching

- The overview page is a server component. It renders static Phase 0 information and passes
  dictionary strings to client components.
- The API readiness card is a client component. It calls the API at runtime and displays a generic
  unavailable state on failure. It does not expose error details.
- No page build depends on a running API. This keeps CI builds deterministic.

### 5.3 Styling and RTL

- Tailwind CSS 4 is configured through `@tailwindcss/postcss`.
- Design tokens are declared in `app/globals.css` with `@theme`.
- Components use direction-neutral flex/grid spacing and avoid physical left/right utilities. When
  directional spacing is needed, use logical utilities (`ms-*`, `me-*`, `ps-*`, `pe-*`,
  `text-start`, `text-end`) so layouts mirror correctly in RTL.
- Flex/grid `gap-*` is preferred over direction-sensitive margins.

### 5.4 Web health route

`GET /api/health` returns a small JSON payload with status, service name, version, and timestamp.
It does not query the database. It is suitable for container and load-balancer liveness checks.

## 6. Backend architecture

### 6.1 Module structure

- `ConfigModule` loads environment files, validates them with Zod, and makes configuration global.
- `PrismaModule` is a global infrastructure module exporting a `PrismaService` that wraps the
  generated Prisma client with `@prisma/adapter-pg`.
- `HealthModule` provides liveness, readiness, and system status behavior.
- `StatusController` exposes `/api/v1/status`.

Future business modules should follow the same pattern: one Nest module per bounded capability,
controllers for HTTP concerns, services for behavior, and explicit dependencies.

### 6.2 API conventions

- Health endpoints are intentionally unversioned: `/health/live`, `/health/ready`.
- Business endpoints use URI versioning under `/api/v1/...`.
- Responses are JSON. Errors must be generic and must not include stack traces, Prisma errors, or
  configuration values.
- CORS is restricted to the configured allowlist. Credentials are enabled for future cookie-based
  authentication, but authentication is not implemented in Phase 0.

### 6.3 Configuration and startup

The API validates:

- `NODE_ENV` — `development`, `test`, or `production`.
- `API_PORT` — integer in the valid port range.
- `DATABASE_URL` — `postgresql://` or `postgres://`.
- `CORS_ORIGINS` — comma-separated HTTP/HTTPS origins.
- `LOG_LEVEL` — supported Nest logger level, applied at bootstrap.

Invalid configuration fails startup with a message that lists invalid keys only. Values are not
echoed. CORS rejects `*` in production. Helmet is enabled; HSTS and CSP are enabled only in
production so local HTTP development is not broken.

## 7. Tenancy and isolation

### 7.1 Data model boundaries

- `Organization` is the tenant root. It has a globally unique `slug`.
- `Branch` belongs to exactly one organization. Its `code` is unique **per organization**, not
  globally.
- `AcademicYear` belongs to exactly one organization. Its name is unique per organization.
- `OrganizationCurrency` belongs to an organization and references the ISO 4217 `Currency`
  reference table.
- Future tenant-owned tables must carry `organization_id`. Future branch-scoped tables must carry
  both `organization_id` and `branch_id`.

### 7.2 Structural protections already present

- `branches` has `UNIQUE (organization_id, code)`.
- `branches` has `UNIQUE (organization_id, id)` and `academic_years` has
  `UNIQUE (organization_id, id)`. These composite keys allow future tables to use composite foreign
  keys such as `(organization_id, branch_id) REFERENCES branches (organization_id, id)`, which makes
  a cross-tenant branch reference impossible at the database level.
- `organization_currencies` uses a composite primary key `(organization_id, currency_code)`.
- Foreign keys use `RESTRICT` for reference data and `CASCADE` for organization-owned children.
- Check constraints enforce currency precision bounds and academic-year date order.

### 7.3 Application-layer enforcement

Phase 0 has no tenant-facing CRUD endpoints, so there is no request tenant context to enforce yet.
When such endpoints are added:

1. Resolve the authenticated user's active organization membership.
2. Resolve the branch assignment for branch-scoped operations.
3. Reject requests whose organization or branch is not authorized, even if the client supplies a
   valid identifier.
4. Apply `organizationId` (and `branchId`) filters in every Prisma query, including nested reads
   and writes.
5. Prefer a request-scoped tenant context plus service-layer helpers so individual controllers
   cannot forget the filter.

PostgreSQL row-level security (RLS) is a possible defense-in-depth layer. It is **not** implemented
in Phase 0 and must be designed together with connection pooling and migration strategy before use.

### 7.4 Cross-branch authorization design (future)

A future role model should distinguish organization-wide roles from branch-scoped roles. A
representative design:

```text
users
  └── memberships (organization_id, user_id, status)
        └── role_assignments (organization_id, branch_id NULL, user_id, role_id)
              └── roles └── role_permissions └── permissions
```

- `branch_id = NULL` means the assignment applies to the whole organization.
- A branch-scoped assignment applies only to that branch.
- A user with a branch-scoped role must not read or mutate another branch's data, even in the same
  organization.
- An organization administrator may be granted an organization-wide assignment.
- Authorization must be checked server-side on every request and covered by tests that attempt
  cross-branch access.

This design is a documented direction, not an implemented feature. The exact role names,
separation-of-duties rules, and approval workflow require product-owner decisions.

## 8. Localization architecture

- `LOCALES = ['ar', 'en']`.
- Arabic is the current fallback locale because Phase 0 has no organization context at the edge.
  Organizations will eventually be able to configure their preferred default.
- `getDirection(locale)` returns `rtl` for Arabic and `ltr` for English.
- Dictionaries are typed against the English dictionary shape, so missing Arabic keys fail
  type-checking.
- User-facing strings must not be hardcoded in components.
- Date, number, and currency formatting will eventually use `Intl` with the active locale. Phase 0
  does not format monetary transactions because there are none.
- Arabic dialect, terminology review, and content governance are recorded as open decisions.

## 9. Money and currency architecture

Phase 0 establishes configuration and pure helpers, not accounting workflows.

### 9.1 Configuration

- `Currency` stores ISO 4217 code, English/Arabic names, and ISO minor units.
- `Organization.baseCurrencyCode` references `Currency`.
- `Organization.currencyPrecision` defines the organization's default precision policy (0–4).
- `Organization.roundingMode` is one of `half_up`, `half_even`, `down`, `up`.
- `OrganizationCurrency` records which currencies an organization enables and allows an optional
  precision override.

### 9.2 Exact arithmetic

- `@sms/shared` provides `toMinorUnits(amount, precision)` and `fromMinorUnits(minor, precision)`
  using `bigint`, never floating point.
- Amounts with more fractional digits than the configured precision are rejected instead of
  silently rounded. Rounding must be an explicit business decision.
- Future monetary database columns must use `numeric(precision, scale)` — for example
  `numeric(19, 4)` — with the currency code stored alongside the amount.

### 9.3 Exchange-rate snapshots (future)

When financial transactions are introduced, each transaction must store an immutable snapshot of
the rate used, including at minimum:

- Transaction amount and currency.
- Organization base currency at the time of posting.
- Exchange rate with explicit precision (for example `numeric(20, 10)`).
- Rate source and capture timestamp.
- The resulting base-currency amount.

A rate table may exist for current/reference rates, but posted transactions must not depend on
mutable rate rows. Snapshot fields are copied into the transaction and are not updated after
posting. This design is documented only; no exchange-rate or transaction table exists in Phase 0.

## 10. Health, observability, and operations

### 10.1 Health endpoints

| Endpoint             | Purpose           | Dependency behavior                             |
| -------------------- | ----------------- | ----------------------------------------------- |
| `GET /health/live`   | Process liveness  | No database query                               |
| `GET /health/ready`  | Traffic readiness | `SELECT 1` against PostgreSQL; `503` on failure |
| `GET /api/v1/status` | Service metadata  | No database query                               |
| `GET /api/health`    | Web liveness      | No database query                               |

Readiness failures return a generic `Database connection failed` check message. They do not expose
driver errors or connection strings.

### 10.2 Logging

- Nest's logger is used.
- Startup logs include the listening port.
- Readiness failures log a generic warning.
- No request bodies, credentials, or connection strings are logged.
- Structured logging, correlation IDs, and metrics are future work.

### 10.3 Migrations

- Prisma migrations are committed SQL files under `apps/api/prisma/migrations`.
- Development uses `prisma migrate dev`.
- CI and deployments use `prisma migrate deploy`.
- Docker Compose runs migrations in a one-shot `migrate` service before the API starts.
- Destructive reset commands must not be run against shared or production databases.

## 11. Security baseline

- Environment validation fails closed.
- Helmet headers are enabled; HSTS/CSP are production-only.
- CORS uses an explicit allowlist and rejects wildcards in production.
- No secrets are committed; `.env.example` contains placeholders.
- CI uses `contents: read`.
- Health/status responses expose no configuration.
- Tenant identifiers are part of the schema; future queries must always scope by tenant.
- No sensitive personal data is stored in Phase 0.
- Authentication, authorization, RLS, audit logging, rate limiting, and CSRF protection for
  cookie-based flows are **not implemented** and are required before production use.

## 12. Testing and CI

- `@sms/shared`, `@sms/i18n`, and `@sms/validation` use Vitest unit tests.
- The web app uses Vitest with jsdom for component tests and a route-handler smoke test.
- The API uses Vitest for unit tests and PostgreSQL-backed integration tests.
- Integration tests verify tenant-scoped uniqueness, cross-tenant read/write filtering, and
  academic-year scoping against a real database.
- GitHub Actions runs install, Prisma generation, migrations, formatting, lint, typecheck, unit
  tests, API integration tests, and builds with a PostgreSQL service container.

## 13. Deliberate exclusions

- No microservices, message broker, Redis, or background job system.
- No authentication or authorization implementation.
- No student, attendance, examination, finance, or accounting schema.
- No exchange-rate or financial transaction tables.
- No offline-first behavior, synchronization, dual-primary replication, or automatic failover.
- No legal, grading, tax, or accounting policy encoded in the system.
- No file storage, notifications, reporting, or third-party integrations.

## 14. Decisions recorded elsewhere

- Deployment profiles and the synchronization gate:
  [deployment-strategy.md](deployment-strategy.md)
- Model-level rationale:
  [../database/data-model-decisions.md](../database/data-model-decisions.md)
- Phase boundaries and open product decisions:
  [../requirements/requirements.md](../requirements/requirements.md),
  [../roadmap/implementation-phases.md](../roadmap/implementation-phases.md)
