# User display preferences

Each authenticated user may store display preferences:

- Preferred language.
- Landing page.
- Date format.
- Time format.
- Table density (`comfortable` or `compact`).
- Theme (`light` or `system`).

Preferences are keyed by organization and user. A user can read and update only their own row; there
is no route parameter for another user's preference row. The service resolves the user from the
authenticated session.

Preferences are display-only. They do not change permissions, security policy, financial values,
attendance data, or module policy. Notification and report preferences remain owned by their
respective modules.

The row is versioned with an increment on every update so a later client can detect stale display
state if needed.
