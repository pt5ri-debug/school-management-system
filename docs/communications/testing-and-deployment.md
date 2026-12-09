# Testing and deployment

## Commands run

```bash
npm run db:setup
npm run typecheck
npm run lint
npm run test
npm run test:concurrency
npm run build
```

## Observed results

- `npm run db:setup`: migration `20261208230000_task_021_communications` applied successfully.
- `npm run typecheck`: passed.
- `npm run lint`: passed.
- `npm run test`: 32 web test files passed, 211 tests passed; package tests also passed.
- `npm run test:concurrency`: `SQLite concurrency check passed: 100 writes from 4 processes in 96 ms`.
- `npm run build`: production build completed successfully.
- Communications-specific test file: 20 tests passed.

Communications tests cover settings defaults and cross-branch rejection, announcement creation and
reference generation, approval/publication/cancellation, notification expiry, published-record
immutability and deletion prevention, branch notification isolation, concurrent publication with one
winner, template validation/rendering, event publication and due reminders, request history and
assignment/response/resolution/closure, cross-branch denial, CSRF rejection, personal notification
isolation, mandatory preference protection, attachment cross-branch denial, and report-export
authorization.

## Local verification

```bash
cp .env.example .env
npm ci
npm run build:packages
npm run db:setup
npm run build
npm run start
```

Open `http://127.0.0.1:3000`, sign in as an administrator, and visit
`/{locale}/admin/communications`, `/{locale}/admin/communications/announcements`,
`/{locale}/admin/communications/events`, `/{locale}/admin/communications/requests`, and
`/{locale}/notifications`.

## Windows 11 and physical LAN status

Windows 11 execution and physical school-LAN testing were not available in this environment. Status:
**NOT TESTED**. The code uses the existing local launcher, SQLite configuration, cookie flags, and
same-origin checks, so no new deployment requirement was introduced.
