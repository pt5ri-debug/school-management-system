-- Organization identity and currency configuration permissions.
INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "name_en", "name_ar", "description") VALUES
    ('perm-organization-manage', 'organization.manage', 'organization', 'manage', 'Manage organization', 'إدارة المؤسسة', 'Edit organization identity, locale, and time zone'),
    ('perm-organization-currency-manage', 'organization.currency.manage', 'organization.currency', 'manage', 'Manage currencies', 'إدارة العملات', 'Configure the base currency, enabled currencies, precision, and rounding policy');

-- Grant the new permissions to existing administrator roles.
INSERT OR IGNORE INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
CROSS JOIN "permissions" p
WHERE r."code" = 'ADMIN'
  AND p."code" IN ('organization.manage', 'organization.currency.manage');

-- Backfill the organization currency configuration for existing organizations.
INSERT OR IGNORE INTO "organization_currencies" ("organization_id", "currency_code", "is_enabled")
SELECT o."id", o."base_currency_code", 1
FROM "organizations" o;
