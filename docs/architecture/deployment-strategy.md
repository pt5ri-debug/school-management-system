# Deployment Strategy

## 1. Decision

Task 007 targets a **single local deployment** on one Windows 11 laptop. The laptop runs the
Next.js application and owns the SQLite database, uploaded files, and backups. The default bind is
loopback-only. A private-LAN bind is supported for a trusted school network; authentication and
permission-based authorization are required for protected routes.

This is a deliberate replacement for the earlier cloud/on-premises dual-profile plan. The previous
Docker Compose, PostgreSQL, and NestJS API stack is archived under `legacy/` and is not part of the
active deployment.

## 2. Deployment profile

| Concern         | Phase 0 decision                                   |
| --------------- | -------------------------------------------------- |
| Host            | One Windows 11 laptop                              |
| Application     | One Next.js process, `HOST`/`PORT` configurable    |
| Data            | `SchoolData/database/school.db` by default         |
| Files           | `SchoolData/documents` by default                  |
| Backups         | `SchoolData/backups` by default                    |
| Network         | Loopback by default; trusted private LAN supported |
| Internet        | Not required at runtime                            |
| Containers      | Not used in the active profile                     |
| Separate API    | Not used; route handlers are the API               |
| Replication     | Not implemented                                    |
| Synchronization | Not implemented                                    |

## 3. Local network vs offline-first

These are different concepts:

- **Local network deployment:** the application runs on the school laptop and clients reach it over
  Wi-Fi/Ethernet. The laptop is the system of record. If the laptop is off, clients cannot use the
  system.
- **Offline-first operation:** each client keeps a local copy and synchronizes later. This is **not
  implemented** and is not claimed.

The school laptop may operate without internet access. That does not make the browser clients
offline-capable, and it does not create a second copy of the data.

## 4. Installation procedure

1. Install Node.js 22.12+ (Node 24 recommended) and npm 10+ on the laptop.
2. Clone or copy the repository to a local folder.
3. Run `npm ci`.
4. Copy `.env.example` to `.env` and adjust data paths if needed.
5. Run `npm run db:setup`.
6. Run `npm run build`.
7. Double-click `Start-School-System.bat`.

The start script:

- verifies `node_modules`, `.env`, and `.next`;
- refuses to start a second managed instance;
- applies pending Prisma migrations;
- starts the server hidden and writes a PID file;
- waits for port 3000;
- prints `http://localhost:3000` and the laptop's private LAN URL;
- warns that HTTP LAN traffic is not encrypted.

## 5. Windows firewall and LAN access

- Allow inbound TCP 3000 only on the private network profile.
- Do not create a public inbound rule.
- Do not port-forward 3000 on the router.
- Use a trusted school Wi-Fi/VLAN. Guest networks should not reach the laptop.
- The default start script binds to `127.0.0.1`, not the LAN. Set `HOST=0.0.0.0` or the private
  IPv4 address to serve the LAN. Protected routes require authentication.
- There is no TLS termination in the application. Plain HTTP is not encrypted; use a trusted private
  network or an approved HTTPS terminator. Set `APP_ORIGIN` and `SESSION_COOKIE_SECURE=true` when
  HTTPS is used.

## 6. Capacity and database decision

The target is 10–20 simultaneously active browsers on the private LAN. SQLite WAL, short
transactions, `BEGIN IMMEDIATE` for read-then-write operations, and bounded busy/locked retries are
required. A synthetic 10/15/20-session benchmark passed with zero errors, lost updates, duplicate
financial rows, scope violations, or integrity failures, and with successful online backup/restore.
See [the workload evidence](../testing/concurrency-load-tests.md).

This is database-level evidence only. The real authenticated application and student/finance
endpoints must be load-tested on the target Windows 11 laptop before deployment. PostgreSQL is not
required for the current single-laptop profile; evaluate it only if the real workload fails or
multiple application writers are required.

## 7. Security posture and constraints

Task 007 implements local authentication, permission-based authorization, branch access, server-side
sessions, CSRF protection, login lockout, and security audit logging. Before real school data is
entered:

1. complete the first-administrator setup and remove `BOOTSTRAP_TOKEN` from `.env`;
2. create individual accounts and assign only the needed roles and branches;
3. restrict the database, upload, backup, and `.env` access with Windows file permissions;
4. review backup access and retention;
5. decide whether TLS is required on the LAN. Plain HTTP is not encrypted.

Do not expose the application to the public internet.

## 8. Data locations and permissions

Default relative locations:

```text
SchoolData/database/school.db    SQLite database
SchoolData/documents/            attachment files
SchoolData/backups/              verified backup folders
SchoolData/logs/server.out.log   process stdout
SchoolData/logs/server.err.log   process stderr
.run/server.pid                  managed process ID
```

Use `DATABASE_URL`, `UPLOAD_DIR`, `BACKUP_DIR`, and `LOG_DIR` to move data to another drive. Keep
uploads and backups outside `apps/web/public/`. Grant write access only to the Windows account that
runs the application. Do not place the database on a network share that multiple machines write to.

## 9. Backup and restore

`Backup-School-Data.bat` / `npm run backup` performs an online SQLite backup, checkpoints WAL into
a standalone database file, copies uploads, writes a manifest with a SHA-256 hash and counts,
verifies `integrity_check`, and prunes old folders by `BACKUP_RETENTION_DAYS`.

Restore outline:

1. Stop the application with `Stop-School-System.bat`.
2. Verify the chosen backup with `npm run verify:backup -- <folder>`.
3. Preserve the current database and uploads under a different name.
4. Copy the backup `school.db` to the configured database path.
5. Copy the backup `uploads/` to the configured upload folder.
6. Start the application and check `/api/health/ready`.
7. Keep the old copy until the school confirms the restored data.

Copy backups to a separate physical drive or approved storage according to school policy. Phase 0
does not encrypt backups.

## 10. Upgrade procedure

1. Stop the application.
2. Back up the current database and uploads.
3. Pull/copy the new version.
4. Run `npm ci`.
5. Run `npm run db:setup` (generates the client and applies committed migrations).
6. Run `npm run build`.
7. Start the application and verify readiness.
8. If the upgrade fails, stop, restore the pre-upgrade backup, and investigate.

Never run two application instances against the same SQLite file during an upgrade.

## 11. Capacity and reliability expectations

- Intended for one school laptop and 10–20 active LAN browsers.
- SQLite WAL supports concurrent readers and short serialized writes. The synthetic benchmark and
  its limitations are documented in [the workload evidence](../testing/concurrency-load-tests.md).
- The application assumes one writer process. Do not run multiple `next start` instances against
  the same database.
- The laptop is a single point of failure. Backups and a documented restore procedure are required.
- Disk space must cover the database, uploads, backups, and logs. Define retention with the school.
- Authenticated application endpoints must be load-tested on the target laptop before deployment.

## 12. Explicitly not implemented

- Cloud hosting or a cloud deployment profile.
- Docker Compose or container orchestration in the active stack.
- PostgreSQL, Redis, queues, or separate API services.
- Dual-primary database replication.
- Automatic bidirectional synchronization.
- Offline-first browser clients.
- Multi-site active/active operation.

Cloud and local installations are separate deployment profiles until a separately designed and
approved synchronization solution exists. Do not claim otherwise in documentation or UI.

## 13. Future decision points

- Multi-organization identities, MFA/SSO, and email-based recovery.
- TLS termination on the LAN.
- A dedicated break-glass recovery CLI for the last administrator.
- Backup encryption and off-device retention.
- Whether a second laptop should be a warm standby, a backup target, or something else.
- If cloud is later required, how data will be migrated and whether synchronization is needed.
- Monitoring and support model for a school-owned Windows laptop.
