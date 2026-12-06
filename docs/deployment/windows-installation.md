# Windows 11 Installation

## 1. Supported runtime

- Windows 11.
- Node.js **22.12 through 25**; **Node 24 LTS is recommended** and is used in CI.
- npm 10 or newer.
- No PostgreSQL, Docker, Redis, or internet connection at runtime.

**Node 26 is not supported by the pinned `better-sqlite3@12.6.0`.** It has no prebuilt binary for
the Node 26 ABI, and source compilation can fail with V8 API errors. Use Node 24 LTS.

## 2. Install Node 24 LTS

Use nvm-windows or the official Node.js LTS installer. If using nvm-windows:

```powershell
nvm install 24
nvm use 24
node -v
npm -v
```

`node -v` must show `v24.x.x`. If an old Node 26 is still first on PATH, reopen PowerShell and check
`where.exe node`.

## 3. First installation

```powershell
cd C:\Users\<user>\Documents\GitHub\school-management-system
npm ci
copy .env.example .env
npm run db:setup
npm run build
```

`db:setup` generates the Prisma client and applies the committed SQLite migration. It creates the
configured database, documents, backups, and logs directories.

## 4. Recommended data layout

The example `.env` uses:

```text
<repository>/
└── SchoolData/
    ├── database/school.db
    ├── documents/
    ├── backups/
    └── logs/
```

The paths are configurable. Keep `SchoolData` outside `apps/web/public/`. Never commit `.env`,
`SchoolData`, database files, uploads, backups, or real school data.

## 5. Network defaults

The default `.env` is local-only:

```dotenv
HOST=127.0.0.1
PORT=3000
```

Open `http://localhost:3000`. For a trusted LAN, set `HOST=0.0.0.0` or the private IPv4 address and
configure `APP_ORIGIN`; protected routes require authentication. Plain HTTP is not encrypted. See
[LAN security](../security/lan-security.md) and [LAN configuration](lan-configuration.md).

## 6. Daily operation

- `Start-School-System.bat`: checks Node/npm, dependencies, `.env`, and `.next`; applies migrations;
  refuses duplicate managed processes; starts the hidden server; waits for the configured port;
  prints the local URL.
- `Stop-School-System.bat`: reads the configured port and PID file; stops only the managed process
  tree; never deletes data.
- `Backup-School-Data.bat`: runs the verified online backup.

Logs go to `SchoolData/logs` by default. The PID file is `.run/server.pid`.

## 7. Offline operation

The runtime has no cloud dependency and no outbound API requirement. The laptop can operate without
internet access. This is **not** offline-first browser operation: clients still need the laptop and
the local network.

## 8. Verification status

The commands above were exercised on Linux in the development environment. The actual Windows 11
installer, PowerShell execution, Windows Firewall, and physical LAN client test are **NOT TESTED**
in this task. Use [the local verification procedure](../testing/concurrency-test-plan.md) on the
target laptop.

## 9. Common failure: `tsc` not recognized

Run `npm ci` from the repository root, not from `apps/web` or a package folder. If dev dependencies
were omitted, run:

```powershell
npm ci --include=dev
```

Node 26 native-module failure is not fixed by `npm rebuild`; install Node 24 LTS first.
