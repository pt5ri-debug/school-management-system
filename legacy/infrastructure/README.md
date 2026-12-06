# Infrastructure

This folder is the entry point for deployment and operational assets. The application is a modular
monolith with two stateless application containers and one PostgreSQL database.

## Where the assets live

| Asset                       | Location                                                                                  |
| --------------------------- | ----------------------------------------------------------------------------------------- |
| API container image         | [`apps/api/Dockerfile`](../apps/api/Dockerfile)                                           |
| Web container image         | [`apps/web/Dockerfile`](../apps/web/Dockerfile)                                           |
| Local and on-premises stack | [`docker-compose.yml`](../docker-compose.yml)                                             |
| CI pipeline                 | [`.github/workflows/ci.yml`](../.github/workflows/ci.yml)                                 |
| Environment template        | [`.env.example`](../.env.example)                                                         |
| Deployment profiles         | [`docs/architecture/deployment-strategy.md`](../docs/architecture/deployment-strategy.md) |

The API image contains a `migrator` target used by the Compose `migrate` service. The web image uses
Next.js standalone output and runs as the non-root `node` user.

## Commands

```bash
# Validate the Compose model without starting containers
docker compose --env-file .env config

# Build all images
docker compose --env-file .env build

# Start PostgreSQL, apply migrations, then start API and web
docker compose --env-file .env up -d --build

# Check service health
docker compose --env-file .env ps
curl http://localhost:3001/health/live
curl http://localhost:3001/health/ready
curl http://localhost:3000/api/health

# Stop the stack without deleting the database volume
docker compose --env-file .env down
```

`docker compose down -v` deletes the PostgreSQL volume and all local data. Use it only for a
disposable development database.

## Configuration and secrets

- Copy `.env.example` to `.env` and replace every placeholder.
- Never commit `.env` or real credentials.
- Inject production secrets through the deployment platform or a protected host secret store.
- `NEXT_PUBLIC_API_BASE_URL` is public by definition; never put a secret in a `NEXT_PUBLIC_*`
  variable.
- CORS must use an explicit allowlist. A wildcard is rejected in production.
- Keep `NODE_ENV=production` in deployed environments so Helmet HSTS and CSP are enabled.

## Deployment profiles

Cloud and on-premises/local-network installations are **separate deployment profiles**. They use the
same images and environment contract, but they are not replicas of each other.

Not implemented and not claimed:

- Dual-primary database replication.
- Automatic bidirectional cloud/local synchronization.
- Offline-first operation.
- Automatic failover.
- Backup automation, monitoring, or TLS termination configuration.

A future synchronization capability requires a separately designed and approved solution. A
local-network deployment still requires connectivity to its local server; it is not offline mode.

## Migrations and startup order

1. PostgreSQL starts and passes its health check.
2. The one-shot `migrate` service runs `prisma migrate deploy`.
3. The API starts and passes `/health/live` and `/health/ready`.
4. The web container starts and passes `/api/health`.

Never start a deployed API against an unmigrated schema. Destructive resets are forbidden outside a
disposable local database.

## Scope

Phase 0 infrastructure is a foundation only. It contains no student, attendance, examination,
finance, accounting, or portal workflows, and no student health data or other sensitive personal
data. Do not add business modules to this folder or to the deployment stack without an approved
phase.
