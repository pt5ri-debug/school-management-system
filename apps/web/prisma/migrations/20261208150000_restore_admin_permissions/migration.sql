-- Restore full system-administrator access for installations that already had an administrator
-- role before Tasks 013-016 added their permissions. Those migrations granted the new permissions
-- only to the legacy "ADMIN" role code, while first-run setup creates "administrator". Bootstrap
-- grants every permission to a new administrator, so existing installations must be repaired here.
INSERT OR IGNORE INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
CROSS JOIN "permissions" p
WHERE r."code" IN ('ADMIN', 'administrator');
