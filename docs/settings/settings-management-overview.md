# System settings and localization — overview

Task 024 adds a central configuration surface for organization-wide defaults. It is an
administration and display-configuration layer, not a replacement for module-owned business
settings.

## Ownership model

- **Central settings owns** organization identity and contact, branch contact and hours, branding,
  supported languages and generated-document language, regional display preferences, printing
  defaults, central numbering schemes, administrative reference data, per-user display preferences,
  configuration history, and safe import/export.
- **Each business module still owns its policy.** Admissions, attendance, examinations, finance,
  library, transportation, HR, documents, communications, and reporting continue to store their own
  settings. The central module links to them and does not duplicate their tables.
- **Security policy remains environment-owned.** Session, password, login-lock, and cookie policy are
  displayed read-only and cannot be lowered from the browser.
- **Finance remains authoritative for currency and exchange rates.** The central currency page calls
  the existing currency service and does not create a second currency mechanism.

## Configuration scopes

| Scope        | Examples                                                                                                         |
| ------------ | ---------------------------------------------------------------------------------------------------------------- |
| Organization | Organization name, legal name, contact details, default language, time zone, printing defaults, branding         |
| Branch       | Branch contact, working days, opening hours, branch language override, branch logo, branch print header/footer   |
| User         | Preferred language, landing page, date/time display, table density, theme                                        |
| Module       | Fee policy, attendance windows, leave policy, exam grading, library borrowing rules, and similar business policy |

## Defaults and precedence

1. User display preference, when present.
2. Branch override, when present.
3. Organization default.
4. Built-in application default.

Business policy is never resolved through this chain; each module resolves its own settings with its
own authorization rules.

## Safe behavior

- Unknown setting keys are rejected by strict validation.
- Configuration writes are transactional and append a history record.
- Sensitive values are redacted from history.
- Import is previewed before it is applied and is limited to non-secret configuration.
- No success message is shown before the server confirms a write.
