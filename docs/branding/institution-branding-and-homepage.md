# Institution branding and public homepage

## Purpose

The public homepage presents the institution rather than the implementation phase. It keeps a
single bilingual hero section with the institution platform introduction, title, and description.
The application header and footer use the institution identity configured by an authorized
administrator, and the header keeps the language switcher and sign-in link. Marketing sections such
as objectives, beneficiaries, management areas, educational stages, benefits, and closing calls to
action are intentionally absent from the current homepage.

## Branding data

Branding is stored on the existing `Organization` record:

| Field            | Purpose                                     |
| ---------------- | ------------------------------------------- |
| `nameEn`         | Institution name in English.                |
| `nameAr`         | Institution name in Arabic.                 |
| `shortNameEn`    | Optional compact English name.              |
| `shortNameAr`    | Optional compact Arabic name.               |
| `sloganEn`       | Optional English slogan.                    |
| `sloganAr`       | Optional Arabic slogan.                     |
| `logoAttachment` | Existing secure local attachment reference. |

The `theme` and `loginMessageEn` / `loginMessageAr` branding settings remain available for
compatibility with the existing settings surface.

## Permissions

- `settings.organization.view` or `settings.dashboard.view` allows reading organization settings.
- `settings.branding.manage` allows changing the institution name, short names, slogans, theme, login
  messages, and logo.
- Only users with access to all branches of their organization can change organization-wide branding.
- Organization scope is resolved from the authenticated session. A client-supplied organization or
  branch identifier is never trusted for branding writes.

The branding tab is available at `/admin/settings/branding`; the settings page maps the `branding`
segment to the branding tab. The existing `/admin/settings/organization` surface remains available
for legal and contact data.

## Logo handling

- Accepted formats: PNG, JPEG, and WebP.
- The MIME type, file extension, magic bytes, and dimensions are checked. SVG and arbitrary files are
  rejected even when the browser reports an image MIME type.
- Minimum dimensions are 16 × 16; maximum dimensions are 4096 × 4096.
- The size limit is `MAX_LOGO_BYTES` (default 2 MiB), capped below the general upload limit.
- Files are written through the existing attachment storage outside `public/`.
- The authenticated settings route returns the logo only to an authorized user.
- The public branding route returns only image bytes for an active organization and never exposes a
  storage path or file name.
- Removing the logo clears the attachment reference and restores the neutral graduation-cap
  placeholder in the header and settings preview.

## Organization scope

Authenticated pages resolve branding from the session organization. Public pages have no session, so
they use the first active organization ordered by creation time. The public logo route also accepts an
optional `organizationSlug` query parameter so a deployment can address a specific organization
without exposing internal identifiers. A branch cannot overwrite organization branding, and one
organization cannot write another organization’s branding.

This local-first deployment normally hosts one school organization. If the deployment later serves
multiple public organizations from one instance, the public entry point must be given an explicit
organization route or host mapping before launch.

## Header and metadata

- `SiteHeader` displays the configured logo, localized institution name, and slogan.
- `SiteFooter` displays the configured name, slogan, contact details when present, and a neutral
  footer description.
- Page metadata uses the localized institution name as the title default and the institution name as
  the title template.
- When no name or slogan is configured, neutral bilingual fallbacks are used. No hard-coded `SMS`
  logo or application title remains in the header.

## Testing

`apps/web/tests/branding/branding.test.ts` covers branding updates, configuration history, permission
denial, organization isolation, PNG and WebP uploads, public logo delivery, SVG/fake/extension/size
rejection, logo removal, unknown organizations, and API authentication/CSRF.

`apps/web/tests/settings/system-settings.test.ts` covers the existing organization and branch logo
paths with a valid PNG fixture.
