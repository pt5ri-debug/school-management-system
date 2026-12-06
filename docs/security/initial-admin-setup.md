# Initial Administrator Setup

## Preconditions

- A fresh database with migrations applied (`npm run db:setup`).
- No users exist. The setup route refuses to run after the first user is created.
- A one-time `BOOTSTRAP_TOKEN` of at least 32 random characters in `.env`.

## Generate a token

PowerShell:

```powershell
-join ((48..57) + (65..90) + (97..122) | Get-Random -Count 48 | ForEach-Object { [char]$_ })
```

Or Node.js:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

Paste the value into `.env` as `BOOTSTRAP_TOKEN=...`. Never commit `.env`, paste the token into source
control, or reuse it as a password. The setup route returns 503 when the value is empty.

## Create the first administrator

1. Start the application.
2. Open `http://<host>:<port>/ar/setup` or `/en/setup`.
3. Enter the setup token, organization details, first branch, and administrator account.
4. Submit. The server creates:
   - the base currency row if it does not exist;
   - the organization (or reuses an existing organization with the same slug);
   - the first branch;
   - the `administrator` and `staff` system roles;
   - the administrator user with `all_branches=true`;
   - the administrator role assignment, branch access, and audit event.
5. Sign in at `/ar/login` or `/en/login`.

The setup route requires the token in the `x-bootstrap-token` header and validates the `Origin` header
when present. It does not create a session automatically. The administrator password is hashed with
Argon2id and never returned.

## After setup

- Remove `BOOTSTRAP_TOKEN` from `.env` or leave it empty. The route is disabled once any user exists,
  but removing the token reduces the attack surface.
- Create individual accounts and assign only the roles and branches they need.
- Do not share the initial administrator account.
- Back up the database after the organization and first branch are configured.

## Recovery

If the first administrator is locked out, use a verified backup or a controlled local database
recovery with the application stopped. A dedicated break-glass CLI is not implemented in Task 007.
See [password-policy.md](password-policy.md).
