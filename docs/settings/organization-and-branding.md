# Organization, branches, branding, and printing

## Organization profile

The organization profile stores:

- Arabic and English organization names.
- Optional legal names.
- Registration number.
- Telephone, official email, and website.
- Arabic and English address.
- Logo attachment reference.

Organization-wide edits require `settings.organization.edit` and all-branch access. A branch-scoped
actor cannot edit the organization record.

## Branches

Branch settings store contact details, Arabic and English address, branch language override, working
days, opening and closing time, date-format override, document-number prefix, branch logo, and
branch print header/footer.

Branch edits require `settings.branch.edit` and access to that branch. The branch is resolved from
the authenticated session and database, never from a browser-supplied organization identifier.

A branch is not a department. Departments remain in their owning business module.

## Branding

Branding includes the organization logo, optional branch logo, theme selection (`light` or `system`),
and optional bilingual login messages. Logos are stored through the existing attachment storage
outside the public web root. Only PNG and JPEG files up to 2 MB are accepted. Access to a branch logo
requires branch access; replacing a logo removes the previous stored file when it is safe to do so.

## Printing defaults

Organization defaults include paper size, orientation, margin in millimetres, bilingual header and
footer text, and page-number display. A branch may override header and footer text. Document-specific
templates remain owned by their modules.

## Validation and audit

- Email and website values are validated.
- Working days are limited to values 0–6.
- Opening and closing times use `HH:mm`.
- Paper size, orientation, and margin are constrained to approved ranges.
- Every accepted change appends a configuration-history row and an audit event.
- No success message is displayed before the server confirms the write.
