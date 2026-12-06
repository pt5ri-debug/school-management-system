# Startup and Shutdown

## 1. Prerequisites

- Node.js 24 LTS (supported range 22.12–25).
- `npm ci` completed from the repository root.
- `.env` created from `.env.example`.
- `npm run db:setup` completed.
- `npm run build` completed.

## 2. Start

Double-click `Start-School-System.bat` or run:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\windows\start.ps1
```

The script:

1. checks Node, npm, `node_modules`, `.env`, and `apps/web/.next`;
2. reads `HOST`, `PORT`, `LOG_DIR`, and `ALLOW_UNAUTHENTICATED_LAN`;
3. refuses a non-loopback host without the explicit override;
4. detects an existing listener or managed PID and avoids starting a duplicate;
5. applies pending Prisma migrations;
6. starts the hidden production server;
7. waits for the configured port;
8. prints the local URL and, only when LAN mode is explicitly enabled, the LAN URL.

It never deletes or resets data.

## 3. Stop

Double-click `Stop-School-System.bat` or run:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\windows\stop.ps1
```

The script reads the configured port and `.run/server.pid`, stops only the managed process tree,
and removes the PID file. If a listener exists without a managed PID, it refuses to kill it
automatically and explains the manual action.

## 4. Logs and PID

- Logs: `LOG_DIR` (`SchoolData/logs` by default).
- PID: `.run/server.pid`.
- Do not edit or delete the PID file while the server is running.

## 5. Local vs LAN

Default:

```dotenv
HOST=127.0.0.1
PORT=3000
ALLOW_UNAUTHENTICATED_LAN=false
```

This is local-only. LAN mode requires an explicit override and is not approved for real school data
until authentication exists. See [LAN configuration](../deployment/lan-configuration.md).

## 6. Offline operation

No internet connection is required at runtime. This is not offline-first browser operation; clients
must reach the laptop over the local network.

## 7. Test status

Startup and shutdown were exercised on Linux through the Node launcher and health routes. The
PowerShell scripts, Windows hidden-process behavior, and Windows PID cleanup are **NOT TESTED** in
this environment.
