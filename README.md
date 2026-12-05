# School Management & Student Affairs System

A bilingual (Arabic and English), multi-branch, multi-currency school management platform for
Kindergarten, Primary, Preparatory, and Secondary stages.

> **Current status: Phase 0 — Foundation only.**
> No student, attendance, examination, finance, accounting, or portal workflows are implemented.
> Phase 1 must not start without explicit approval.

## What Phase 0 delivers

- An npm-workspaces TypeScript monorepo with a Next.js frontend, NestJS API, and three shared
  packages.
- Organization and branch data boundaries in PostgreSQL, with composite tenant keys and domain
  check constraints.
- Arabic and English dictionaries, locale-aware routing, `dir="rtl"` / `dir="ltr"` layout support,
  and a language switcher.
- Multi-currency configuration foundations: ISO 4217 currency reference data, an organization base
  currency, currency precision, rounding policy, and per-organization enabled currencies.
- A minimal Prisma schema for `Organization`, `Branch`, `AcademicYear`, `Currency`, and
  `OrganizationCurrency`. Exchange-rate snapshots and financial transaction tables are deliberately
  deferred.
- Liveness and readiness health endpoints for the API, a web health route, and automated smoke
  tests.
- Multi-stage Dockerfiles, a Docker Compose stack (PostgreSQL, migrations, API, web), and a
  least-privilege GitHub Actions workflow.
- Documentation for architecture, requirements, deployment profiles, data-model decisions, and the
  implementation roadmap.

## Technology stack

| Area            | Choice                                  | Pinned version        |
| --------------- | --------------------------------------- | --------------------- |
| Runtime         | Node.js                                 | 24.x in CI            |
| Package manager | npm workspaces                          | npm 12 locally        |
| Language        | TypeScript                              | 5.9.3                 |
| Frontend        | Next.js App Router, React, Tailwind CSS | 16.5.0, 19.3.1, 4.3.5 |
| Backend         | NestJS REST API                         | 12.6.3                |
| Database        | PostgreSQL                              | 17                    |
| ORM             | Prisma Client and Prisma Migrate        | 7.10.1                |
| Validation      | Zod                                     | 4.6.7                 |
| Unit tests      | Vitest                                  | 5.1.2                 |
| Lint/format     | ESLint flat config, Prettier            | 10.16.0, 3.10.2       |

Prisma 7 is the current stable major. It is ESM-first and requires a driver adapter; this repository
uses `@prisma/adapter-pg` and a generated client with `moduleFormat = "esm"`. NestJS 12 is also
ESM-only, so the API package is `"type": "module"` and uses `NodeNext` module resolution.

## Repository layout

```text
.
├── apps
│   ├── api                 # NestJS REST API, Prisma schema and migrations
│   └── web                 # Next.js App Router frontend
├── packages
│   ├── i18n                # Arabic/English dictionaries, locale and direction helpers
│   ├── shared              # Domain types, school stages, money and tenant helpers
│   └── validation          # Shared Zod schemas
├── docs
│   ├── architecture        # architecture.md, deployment-strategy.md
│   ├── database            # data-model-decisions.md
│   ├── requirements        # requirements.md
│   └── roadmap             # implementation-phases.md
├── infrastructure          # Deployment entry point and operational notes
├── .github/workflows/ci.yml
├── docker-compose.yml
├── .env.example
├── AGENTS.md
└── README.md
```

## Prerequisites

- Node.js **22.12 or newer** (Node 24 is used in CI).
- npm **10 or newer** (npm 12 is used locally).
- PostgreSQL **17** for host-run development, or Docker with Compose v2.
- Docker **24 or newer** if you want to run the containerized stack.

## Quick start: host-run development

1. Create your local environment file and replace the placeholder password:

   ```bash
   cp .env.example .env
   ```

   Set `POSTGRES_PASSWORD` and the matching password inside `DATABASE_URL`. The two values must
   match. Compose interpolates `POSTGRES_PASSWORD` directly into its internal database URL, so use
   URL-safe characters (`A-Z`, `a-z`, `0-9`, `_`, `-`) for the Compose password, or set
   `COMPOSE_DATABASE_URL` to an internal URL with percent-encoded credentials. For a host-run
   PostgreSQL instance, percent-encode special characters inside `DATABASE_URL`. Never commit
   `.env`.

2. Install dependencies:

   ```bash
   npm install
   ```

3. Start PostgreSQL:

   ```bash
   docker compose up -d postgres
   ```

   If you already have PostgreSQL 17 running locally, skip this step and point `DATABASE_URL` at it.

4. Generate the Prisma client and apply the committed migration:

   ```bash
   npm run prisma:generate
   npm run prisma:migrate:deploy
   ```

5. Start the API and web app together:

   ```bash
   npm run dev
   ```

   `npm run dev` builds the shared packages first, then starts:
   - Web: <http://localhost:3000> (redirects to `/ar` or `/en`)
   - API liveness: <http://localhost:3001/health/live>
   - API readiness: <http://localhost:3001/health/ready>
   - API status: <http://localhost:3001/api/v1/status>

## Environment configuration

All configuration is environment-based. The API validates its environment with Zod at startup and
fails fast with a message that lists invalid keys without echoing values.

| Variable                   | Required | Default                 | Purpose                                                 |
| -------------------------- | -------- | ----------------------- | ------------------------------------------------------- |
| `POSTGRES_USER`            | Docker   | `sms`                   | PostgreSQL user for Compose                             |
| `POSTGRES_PASSWORD`        | Docker   | none — must be set      | PostgreSQL password for Compose                         |
| `POSTGRES_DB`              | Docker   | `school_management`     | PostgreSQL database for Compose                         |
| `POSTGRES_PORT`            | Docker   | `5432`                  | Host port mapped to PostgreSQL                          |
| `DATABASE_URL`             | Yes      | none                    | PostgreSQL connection string used by Prisma and the API |
| `NODE_ENV`                 | No       | `development`           | `development`, `test`, or `production`                  |
| `API_PORT`                 | No       | `3001`                  | API listening port                                      |
| `CORS_ORIGINS`             | No       | `http://localhost:3000` | Comma-separated browser origins allowed to call the API |
| `LOG_LEVEL`                | No       | `log`                   | Nest logger level                                       |
| `NEXT_PUBLIC_API_BASE_URL` | No       | `http://localhost:3001` | Browser-visible API base URL; baked into the web build  |

The API also accepts a root `.env` file when run from `apps/api`. Environment variables already set
in the process take precedence over file values.

## Root scripts

| Command                         | What it does                                                             |
| ------------------------------- | ------------------------------------------------------------------------ |
| `npm run dev`                   | Build shared packages and run API + web in watch mode                    |
| `npm run build:packages`        | Compile `@sms/shared`, `@sms/i18n`, `@sms/validation` to `dist`          |
| `npm run build`                 | Build packages, API, and web                                             |
| `npm run lint`                  | ESLint across the repository                                             |
| `npm run lint:fix`              | ESLint with automatic fixes                                              |
| `npm run typecheck`             | Build packages, generate Next.js route types, then typecheck API and web |
| `npm run test`                  | Build packages, then run all unit/component tests                        |
| `npm run test:e2e`              | Build packages, then run API integration tests against PostgreSQL        |
| `npm run format`                | Format with Prettier                                                     |
| `npm run format:check`          | Verify formatting without writing                                        |
| `npm run prisma:generate`       | Generate the Prisma client                                               |
| `npm run prisma:migrate`        | Create/apply a development migration (`prisma migrate dev`)              |
| `npm run prisma:migrate:deploy` | Apply committed migrations (`prisma migrate deploy`)                     |

Run `npm run build` with `NODE_ENV` unset or set to `production`. If a shell has exported
`NODE_ENV=development` from a sourced `.env`, Next.js refuses to create a production build.

## Health and status endpoints

| Endpoint             | Service | Behavior                                                                                            |
| -------------------- | ------- | --------------------------------------------------------------------------------------------------- |
| `GET /health/live`   | API     | Returns `200` when the process is alive; does not query PostgreSQL                                  |
| `GET /health/ready`  | API     | Runs `SELECT 1`; returns `200` when PostgreSQL is reachable, otherwise `503` with a generic message |
| `GET /api/v1/status` | API     | Returns service metadata and Phase 0 capabilities; no configuration or secrets                      |
| `GET /api/health`    | Web     | Returns `200` with the web service name and version                                                 |

The readiness response never includes database error details, connection strings, or credentials.

## Tests

```bash
# Unit and component tests (no database required)
npm run test

# API integration tests; requires PostgreSQL and applied migrations
npm run test:e2e
```

The integration tests exercise a real PostgreSQL database and verify:

- Liveness, readiness, and status responses.
- That the same branch code can exist in two organizations.
- That a duplicate branch code inside one organization is rejected.
- That academic year names are scoped per organization.
- That a branch cannot be read or mutated through another organization's scope.

GitHub Actions runs install, Prisma generation, migrations, formatting, lint, typecheck, unit tests,
API integration tests, and builds in `.github/workflows/ci.yml` with `contents: read` permissions
and a PostgreSQL service container.

## Docker: full stack

1. Create `.env` from `.env.example` and set a strong `POSTGRES_PASSWORD`.
2. Build and start everything:

   ```bash
   docker compose up --build
   ```

   Compose starts PostgreSQL, runs `prisma migrate deploy` in a one-shot `migrate` service, then
   starts the API and web containers. The web container waits for the API health check.

3. Open:
   - Web: <http://localhost:3000>
   - API liveness: <http://localhost:3001/health/live>
   - API readiness: <http://localhost:3001/health/ready>

4. Stop the stack:

   ```bash
   docker compose down
   ```

   `docker compose down -v` also deletes the PostgreSQL volume and all local data. Use it only when
   you intend to destroy the development database.

The Docker images are multi-stage and run as the non-root `node` user. The web image uses Next.js
standalone output. The API runtime image is pruned of development dependencies; migrations run in a
separate `migrator` build target that retains the Prisma CLI.

## Deployment profiles

The same containerized application supports two deployment profiles:

- **Cloud profile:** managed PostgreSQL, HTTPS termination, managed secrets, off-host backups, and
  horizontal scaling at the stateless API/web layers.
- **On-premises / local-network profile:** Docker Compose on a school server, local PostgreSQL
  volume, HTTPS reverse proxy, local backups, and preloaded images for sites with limited internet
  access.

These are **separate deployment profiles**. Cloud and local installations are not synchronized.
There is no dual-primary database replication, no automatic bidirectional synchronization, and no
offline-first operation. A local-network deployment still requires connectivity to its local server;
it is not the same thing as offline operation.

See [docs/architecture/deployment-strategy.md](docs/architecture/deployment-strategy.md) for the
full profile design, security requirements, backup expectations, and the gate that a future
synchronization solution must pass before it can be approved.

## Security baseline

- No secrets are committed. `.env` files are ignored; `.env.example` contains placeholders only.
- The API validates environment configuration and does not log connection strings or credentials.
- Health and status responses expose no configuration or database details.
- Helmet security headers are enabled. HSTS and CSP are enabled only in production so local HTTP
  development is not broken.
- CORS uses an explicit origin allowlist and refuses a wildcard in production.
- The CI workflow uses least-privilege `contents: read` permissions.
- Phase 0 stores no student health data or other sensitive personal data.
- Authentication, authorization, row-level security, and audit logging are **not implemented yet**.
  They are Phase 1+ work and must not be assumed by clients.

## Known limitations and intentionally deferred work

- No authentication, sessions, roles, or authorization guards.
- No student, guardian, staff, attendance, examination, finance, or accounting modules.
- No exchange-rate table or financial transaction table; the design is documented only.
- No row-level security in PostgreSQL. Tenant isolation currently relies on schema design,
  application-layer discipline, and composite keys for future foreign keys.
- No Redis, background job queue, or cache. Phase 0 has no concrete need for them.
- No offline synchronization, dual-primary replication, or conflict resolution.
- No file storage, notifications, reporting, or integrations.
- No Next.js-specific ESLint plugin: the current `eslint-config-next` React plugin peer range does
  not include ESLint 10. The repository uses ESLint 10 with `typescript-eslint` and
  `eslint-plugin-react-hooks`, plus Next.js type checking during `next build`.
- The Prisma client is generated into `apps/api/src/generated/` and is gitignored. Run
  `npm run prisma:generate` after installing dependencies or changing the schema.
- Next.js generates `apps/web/next-env.d.ts` and `.next/types`; both are gitignored. The web
  `typecheck` script runs `next typegen` before `tsc` so a clean checkout can typecheck without a
  prior build.

## Documentation

- [Architecture](docs/architecture/architecture.md)
- [Requirements](docs/requirements/requirements.md)
- [Deployment strategy](docs/architecture/deployment-strategy.md)
- [Data-model decisions](docs/database/data-model-decisions.md)
- [Implementation phases](docs/roadmap/implementation-phases.md)
- [Infrastructure](infrastructure/README.md)
- [Engineering agent guidance](AGENTS.md)

## Phase discipline

This repository implements one phase at a time. Phase 0 is a foundation, not a partially working
school system. Do not add business modules, legal rules, grading rules, tax rules, or accounting
policies without an approved requirements decision. Do not start Phase 1 without explicit approval.
