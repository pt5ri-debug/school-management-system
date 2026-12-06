# Password Policy and Recovery

## Policy

Password rules are configurable through `.env`:

| Variable                  | Default | Meaning                                            |
| ------------------------- | ------- | -------------------------------------------------- |
| `PASSWORD_MIN_LENGTH`     | `12`    | Minimum accepted length.                           |
| `PASSWORD_MAX_LENGTH`     | `128`   | Maximum accepted length; longer input is rejected. |
| `PASSWORD_REQUIRE_UPPER`  | `true`  | Require an uppercase Latin letter.                 |
| `PASSWORD_REQUIRE_LOWER`  | `true`  | Require a lowercase Latin letter.                  |
| `PASSWORD_REQUIRE_NUMBER` | `true`  | Require a digit.                                   |
| `PASSWORD_REQUIRE_SYMBOL` | `false` | Require a non-alphanumeric character when enabled. |

Passwords are also rejected when they are in the built-in common-password list, contain control
characters, or contain the email local part when it is at least four characters long. The policy is
enforced when a user is created, when an administrator issues a reset, and when a user changes their
own password. It is not a legal or regulatory password policy; the school should review the values.

## Storage

- Passwords are never stored in plaintext.
- Argon2id hashes are stored in `users.password_hash`.
- The raw password is never written to `AuditLog`, `login_attempts`, application logs, test fixtures,
  documentation, or API responses.
- Password reset tokens are random, stored only as SHA-256 hashes, expire after
  `PASSWORD_RESET_TOKEN_MINUTES`, and are marked used after one successful reset.

## User-initiated change

`POST /api/v1/auth/password` requires the current password, the CSRF token, and an authenticated
session. On success the user's other sessions are revoked. The current session remains valid.

## Administrator-issued recovery

1. An administrator with `security.user.manage` calls
   `POST /api/v1/admin/users/:id/password-reset`.
2. The response contains a one-time reset token. It is not written to the audit log.
3. The administrator gives the token to the user through a trusted local channel.
4. The user calls `POST /api/v1/auth/reset-password` with the token and a new password.
5. The token is consumed, the password changes, and all of the user's sessions are revoked.

The token is displayed once in the administration console. Do not paste it into chat, email, source
control, or a ticket.

## Break-glass limitation

If the only administrator cannot authenticate and no second administrator exists, there is no
self-service web recovery path. The supported recovery path is to restore a verified backup and use
a known administrator account, or to perform a controlled local database recovery with the
application stopped. A dedicated break-glass CLI is a future decision; it is not implemented in
Task 007. Do not add a default password or a hidden bypass.
