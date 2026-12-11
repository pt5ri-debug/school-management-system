ALTER TABLE "student_import_batches" ADD COLUMN "forced_rows" INTEGER NOT NULL DEFAULT 0;

INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description") VALUES
('perm-student-import-force','student.import.force','student.import','create','branch','Force import incomplete student rows','استيراد قسري لصفوف الطلاب غير المكتملة','Import Excel rows with validation errors as inactive student profiles with placeholder data for correction.');

INSERT OR IGNORE INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
CROSS JOIN "permissions" p
WHERE r."code" IN ('ADMIN', 'administrator')
  AND p."code" = 'student.import.force';
