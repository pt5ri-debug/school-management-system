# Localization, translations, and regional display

## Supported languages

The application currently supports Arabic (`ar`) and English (`en`). Arabic is the default. The
organization stores its default language, supported-language list, and generated-document language.

The default language must be one of the supported languages. Additional languages require an
approved localization design and are not enabled by the current implementation.

## Business translation overrides

Built-in system dictionary keys are not editable from the browser. The central module stores
organization overrides only for approved business namespaces:

- `business`
- `report`
- `certificate`
- `document`

Keys beginning with `meta.`, `common.`, `nav.`, `auth.`, `admin.`, or `security.` are protected. The
server rejects protected-key writes and protected-row deletion even if a client bypasses the UI.

Overrides are organization-scoped, bilingual, versioned, and audited. They are intended for labels
that must vary by school, such as certificate wording or report titles. They are not a mechanism for
changing authentication, navigation, or security messages.

## Regional display

The organization stores time zone, date format, time format, calendar display, number format, and
first day of week. A user may override date/time display and language for their own account.

Supported display values:

- Date: `DD/MM/YYYY`, `MM/DD/YYYY`, `YYYY-MM-DD`, `DD MMM YYYY`.
- Time: `24h`, `12h`.
- Calendar display: Gregorian, Hijri (`islamic-umalqura`).
- Numbers: Western digits, Arabic-Indic digits.
- Week start: 0–6.

Display settings affect presentation only. Stored dates remain ISO/UTC values and stored monetary
amounts remain integer minor units. Formatting helpers live in `lib/settings/format.ts`.

## Arabic and RTL

The existing i18n package provides direction (`rtl` for Arabic, `ltr` for English). Forms use
`dir="rtl"` on Arabic text inputs. The page inherits the application locale direction.

## Safe fallback

If an override is missing, the built-in dictionary value is used. If a regional display value is
invalid, validation rejects the write rather than silently storing an unusable format.
