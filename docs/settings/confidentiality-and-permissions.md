# Confidentiality and permissions

## Permission groups

The module uses the existing authentication and RBAC system. Permission codes include:

| Area            | Codes                                                      |
| --------------- | ---------------------------------------------------------- |
| Dashboard       | `settings.dashboard.view`                                  |
| Organization    | `settings.organization.view`, `settings.organization.edit` |
| Branches        | `settings.branch.view`, `settings.branch.edit`             |
| Branding        | `settings.branding.manage`                                 |
| Languages       | `settings.language.manage`                                 |
| Translations    | `settings.translation.manage`                              |
| Regional        | `settings.regional.manage`                                 |
| Currency        | `settings.currency.manage`                                 |
| Numbering       | `settings.numbering.view`, `settings.numbering.manage`     |
| Reference data  | `settings.reference.view`, `settings.reference.manage`     |
| Modules         | `settings.module.view`                                     |
| Printing        | `settings.printing.manage`                                 |
| Security status | `settings.security.view`, `settings.security.manage`       |
| Backup status   | `settings.backup.view`, `settings.backup.manage`           |
| History         | `settings.history.view`                                    |
| Restore         | `settings.restore`                                         |
| Import/export   | `settings.import`, `settings.export`                       |

The migration grants these permissions to the legacy `ADMIN` role and the bootstrap
`administrator` role. Deny-by-default applies everywhere else.

## Organization and branch isolation

- Organization-wide writes require all-branch access. This includes organization profile,
  organization branding, organization numbering schemes, organization reference data,
  organization-wide translation overrides, and configuration import/export.
- Branch writes require access to that branch.
- Branch-scoped reads return only accessible branches.
- Cross-organization identifiers return not found.
- Browser-supplied organization, branch, scheme, category, and user identifiers are never trusted as
  authorization.

## Confidential data

Central settings does not expose:

- Passwords, password hashes, sessions, or CSRF tokens.
- Employee records, salaries, contracts, evaluations, or medical data.
- Document contents or storage paths.
- Backup filesystem paths.
- Raw environment secrets.

Security status exposes effective policy values only. Backup status exposes counts and manifest
metadata, not paths or file contents.

## Logo access

Organization logos are branding assets, not confidential documents. Branch logos require branch
access. Logos are served from the attachment store outside the public web root and are validated for
MIME type and size.

## Translation protection

Protected translation prefixes cannot be overridden or deleted through the business-translation
surface. This prevents a translation editor from changing security or navigation messages.

## Export

Configuration export requires `settings.export`. It contains non-secret organization, branch,
numbering, reference-data, and translation-override configuration. It excludes security policy,
credentials, employee data, document contents, and filesystem paths.
