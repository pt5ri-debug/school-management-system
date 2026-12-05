# Deployment Strategy

## 1. Summary

The application supports two deployment profiles built from the same source and container images:

1. **Cloud profile** — managed infrastructure, HTTPS, managed secrets, off-host backups.
2. **On-premises / local-network profile** — Docker Compose on a school server, local PostgreSQL,
   local backups, optional internet access.

These profiles are **separate installations**. They are not replicas of each other. There is no
dual-primary database replication, no automatic bidirectional synchronization, and no offline-first
operation. A future synchronization solution requires a separate design and explicit approval.

## 2. Deployment profiles

| Concern    | Cloud profile                          | On-premises / local-network profile               |
| ---------- | -------------------------------------- | ------------------------------------------------- |
| Compute    | Managed containers or VMs              | School server or local VM host                    |
| Database   | Managed PostgreSQL 17 with backups     | PostgreSQL 17 container with a local volume       |
| TLS        | Managed certificate at load balancer   | Reverse proxy with organization certificate       |
| Secrets    | Managed secret store                   | Protected environment file or host secret store   |
| Internet   | Available                              | May be limited or intermittent                    |
| Updates    | Rolling image deployment               | Planned maintenance window with preloaded images  |
| Scaling    | Horizontal at stateless API/web layers | Vertical, or multiple app containers if justified |
| Backups    | Automated, off-host, tested restores   | Scheduled local backups plus off-site copies      |
| Monitoring | Managed metrics/logs                   | Local logs plus optional remote forwarding        |

Both profiles use the same environment-variable contract and the same migration mechanism.

## 3. Cloud topology

```mermaid
flowchart TB
  U[Users] -->|HTTPS| LB[Load balancer / TLS termination]
  LB --> W1[Web container]
  LB --> W2[Web container]
  W1 --> A1[API container]
  W2 --> A2[API container]
  A1 --> DB[(Managed PostgreSQL 17)]
  A2 --> DB
  A1 --> SM[Secret manager]
  A2 --> SM
  DB --> BK[Off-host backups]
```

Recommended properties:

- TLS terminated before the application; HTTP redirected to HTTPS.
- API and web containers are stateless and replaceable.
- PostgreSQL is not exposed to the public internet.
- Database credentials come from a managed secret store, never from an image or repository.
- Backups are automated, encrypted, retained according to policy, and restore-tested.
- Logs and metrics are shipped off-host.
- Network policies allow only the web-to-API and API-to-database paths required.

## 4. On-premises / local-network topology

```mermaid
flowchart TB
  LAN[School LAN users] -->|HTTPS| RP[Reverse proxy / TLS]
  RP --> W[Web container]
  W --> A[API container]
  A --> DB[(PostgreSQL 17 container + volume)]
  A --> HC[API health check]
  W --> HC2[Web health check]
  DB --> BK[Scheduled local backup]
  BK --> OFF[Off-site backup copy]
```

Recommended properties:

- A reverse proxy terminates TLS with an organization-controlled certificate.
- PostgreSQL uses a named volume on a reliable local disk; the volume is included in backups.
- Containers run as non-root where possible; the provided images use the `node` user.
- Images are preloaded during a maintenance window for sites with limited internet access.
- The server has a static local address or stable DNS name on the school network.
- Time synchronization is configured; incorrect clock time affects TLS and audit timestamps.
- Local backups are copied off the server so a disk failure does not destroy both data and backups.
- Remote access, if required, goes through an approved VPN or gateway, not a direct database
  exposure.

### 4.1 Local network is not offline-first

A local-network deployment still requires connectivity between users and the school server. It does
**not** provide:

- Offline browser operation.
- Store-and-forward synchronization.
- Conflict resolution between disconnected sites.
- Background replication to a cloud installation.
- Automatic failover to another site.

Any of those capabilities require a separately designed solution.

## 5. Environment contract

| Variable                   | Profile | Notes                                                   |
| -------------------------- | ------- | ------------------------------------------------------- |
| `DATABASE_URL`             | Both    | PostgreSQL connection string; must not be committed     |
| `NODE_ENV`                 | Both    | `production` in deployed environments                   |
| `API_PORT`                 | Both    | API listen port, default `3001`                         |
| `CORS_ORIGINS`             | Both    | Explicit web origin(s); wildcard rejected in production |
| `NEXT_PUBLIC_API_BASE_URL` | Both    | Browser-visible API URL; baked into the web build       |
| `POSTGRES_USER`            | Compose | PostgreSQL user                                         |
| `POSTGRES_PASSWORD`        | Compose | Must be supplied through `.env` or secret injection     |
| `POSTGRES_DB`              | Compose | PostgreSQL database name                                |
| `POSTGRES_PORT`            | Compose | Host port mapping                                       |
| `COMPOSE_DATABASE_URL`     | Compose | Optional internal URL override for encoded passwords    |

Secrets must be injected at deployment time. Do not bake them into images, Docker Compose files,
source code, build arguments, or documentation. `NEXT_PUBLIC_*` values are public by definition and
must never contain secrets.

Compose interpolates `POSTGRES_PASSWORD` directly into its internal database URL. Use URL-safe
password characters (`A-Z`, `a-z`, `0-9`, `_`, `-`) for the Compose profile, or set
`COMPOSE_DATABASE_URL` to an internal URL with percent-encoded credentials. Host-run PostgreSQL
connection strings must percent-encode reserved URL characters in `DATABASE_URL`.

## 6. Container images

- **API image** (`apps/api/Dockerfile`):
  - Multi-stage build.
  - Prisma client generated at build time.
  - Runtime stage is pruned of development dependencies.
  - Runs as the non-root `node` user.
  - Exposes port `3001`.
  - Includes a `migrator` target that retains the Prisma CLI and migrations.
- **Web image** (`apps/web/Dockerfile`):
  - Multi-stage build.
  - Next.js standalone output.
  - Runs as the non-root `node` user.
  - Exposes port `3000`.

The images are portable across profiles. Registry choice, image signing, and vulnerability scanning
are deployment decisions for the organization; Phase 0 does not configure a registry.

## 7. Database migrations

- Migrations are committed SQL files under `apps/api/prisma/migrations`.
- CI and deployments use `prisma migrate deploy`.
- Docker Compose runs a one-shot `migrate` service before the API starts.
- The API must not start against an unmigrated schema in a deployed environment.
- Migrations must be forward-only in shared environments. Destructive resets are forbidden outside
  disposable local databases.
- Before a production migration, take a verified backup and review the SQL for locking and data-loss
  risk.
- Rollback strategy must be defined per migration. Phase 0 has only the initial migration; future
  phases must document expand/contract strategies for breaking changes.

## 8. Health checks and startup ordering

| Component     | Check               | Expected                                |
| ------------- | ------------------- | --------------------------------------- |
| PostgreSQL    | `pg_isready`        | Accepting connections                   |
| API liveness  | `GET /health/live`  | `200`                                   |
| API readiness | `GET /health/ready` | `200` only when PostgreSQL is reachable |
| Web liveness  | `GET /api/health`   | `200`                                   |

Docker Compose uses:

- PostgreSQL health check before running migrations.
- `migrate` completion before starting the API.
- API health before starting the web container.

Kubernetes or another orchestrator should use the same liveness/readiness split. Do not send traffic
to an API instance whose readiness check fails.

## 9. Security requirements

- Use HTTPS in every deployed environment.
- Keep `NODE_ENV=production` in production so HSTS and CSP are enabled.
- Keep CORS restricted to the actual web origin.
- Store database credentials in a secret manager or protected host secret store.
- Do not expose PostgreSQL ports outside the private network.
- Run containers as non-root.
- Apply operating-system and image security updates on a defined schedule.
- Scan images for vulnerabilities before release.
- Restrict administrative access to the database and host.
- Configure log retention and access controls.
- Do not log personal data, credentials, tokens, or connection strings.
- Phase 0 has no authentication. Do not expose a Phase 0 deployment to untrusted users as if it were
  a complete school system.

## 10. Backup and recovery

Phase 0 defines expectations but does not automate backups. Before any real data is stored:

- Define recovery point objective (RPO) and recovery time objective (RTO).
- Schedule PostgreSQL backups appropriate to the data volume.
- Encrypt backups at rest and in transit.
- Store at least one copy off the primary host.
- Test restore procedures on a schedule.
- Document who can restore and who approves a restore.
- Ensure backups do not contain secrets in plaintext beyond what the database itself contains.

No backup automation is implemented in Phase 0.

## 11. Data residency and privacy

- Cloud and on-premises installations may have different residency obligations.
- The organization must approve where data is stored and who can access it.
- Phase 0 stores no student health data or other sensitive personal data.
- Future phases require a data protection review before storing personal data.
- Cross-border access and synchronization require explicit approval.

## 12. Upgrade strategy

1. Review release notes and migration SQL.
2. Take a verified database backup.
3. Build and scan new images.
4. Apply migrations in a controlled maintenance window.
5. Deploy the API, then the web app.
6. Verify health endpoints and a smoke-test flow.
7. Keep the previous image tags available for rollback.
8. For breaking schema changes, use expand/contract migrations so old and new application versions
   can coexist during the rollout.

Phase 0 does not implement blue/green or canary deployment. The stateless design supports them in a
future deployment pipeline.

## 13. Synchronization gate (explicitly not implemented)

Cloud and local deployments are separate profiles. If the organization later requires data exchange
between them, a separate design must be approved first. That design must address:

- Which entities are shared and which are site-local.
- Identity and ownership of records created in different sites.
- Conflict detection and resolution rules.
- Ordering, idempotency, and replay protection.
- Audit trail and provenance.
- Data residency and encryption.
- Failure handling and reconciliation.
- Authorization across sites.
- Testing strategy, including partitioned-network scenarios.

Until such a design is approved, do not claim that synchronization exists, do not add replication,
and do not imply that local deployments automatically reconcile with the cloud.

## 14. Phase 0 operational limitations

- No production authentication or authorization.
- No automated backups.
- No monitoring stack, alerting, or centralized logging.
- No image registry, signing, or vulnerability-scanning pipeline.
- No TLS termination configuration in the repository.
- No high availability or automatic failover.
- No synchronization or offline mode.

These are deliberate Phase 0 exclusions, not hidden capabilities.
