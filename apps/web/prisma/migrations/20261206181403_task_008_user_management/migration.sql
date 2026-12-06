-- CreateTable
CREATE TABLE "person_profiles" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT,
    "profile_type" TEXT NOT NULL,
    "reference_code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "person_profiles_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "person_profiles_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "guardian_student_links" (
    "organization_id" TEXT NOT NULL,
    "guardian_profile_id" TEXT NOT NULL,
    "student_profile_id" TEXT NOT NULL,
    "relationship" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY ("organization_id", "guardian_profile_id", "student_profile_id"),
    CONSTRAINT "guardian_student_links_organization_id_guardian_profile_id_fkey" FOREIGN KEY ("organization_id", "guardian_profile_id") REFERENCES "person_profiles" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "guardian_student_links_organization_id_student_profile_id_fkey" FOREIGN KEY ("organization_id", "student_profile_id") REFERENCES "person_profiles" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_permissions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "module" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "scope" TEXT NOT NULL DEFAULT 'organization',
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "description" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_permissions" ("action", "code", "created_at", "description", "id", "module", "name_ar", "name_en") SELECT "action", "code", "created_at", "description", "id", "module", "name_ar", "name_en" FROM "permissions";
DROP TABLE "permissions";
ALTER TABLE "new_permissions" RENAME TO "permissions";
CREATE UNIQUE INDEX "permissions_code_key" ON "permissions"("code");
CREATE INDEX "permissions_module_action_idx" ON "permissions"("module", "action");
CREATE TABLE "new_users" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "username" TEXT,
    "employee_number" TEXT,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT,
    "category" TEXT NOT NULL DEFAULT 'ADMIN_STAFF',
    "password_hash" TEXT NOT NULL,
    "password_changed_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "must_change_password" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "is_locked" BOOLEAN NOT NULL DEFAULT false,
    "locked_reason" TEXT,
    "locked_at" DATETIME,
    "all_branches" BOOLEAN NOT NULL DEFAULT false,
    "default_branch_id" TEXT,
    "person_profile_id" TEXT,
    "failed_login_count" INTEGER NOT NULL DEFAULT 0,
    "locked_until" DATETIME,
    "last_login_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "users_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "users_organization_id_default_branch_id_fkey" FOREIGN KEY ("organization_id", "default_branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "users_organization_id_person_profile_id_fkey" FOREIGN KEY ("organization_id", "person_profile_id") REFERENCES "person_profiles" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_users" ("all_branches", "created_at", "email", "failed_login_count", "id", "is_active", "last_login_at", "locked_until", "name_ar", "name_en", "organization_id", "password_changed_at", "password_hash", "updated_at") SELECT "all_branches", "created_at", "email", "failed_login_count", "id", "is_active", "last_login_at", "locked_until", "name_ar", "name_en", "organization_id", "password_changed_at", "password_hash", "updated_at" FROM "users";
DROP TABLE "users";
ALTER TABLE "new_users" RENAME TO "users";
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");
CREATE UNIQUE INDEX "users_person_profile_id_key" ON "users"("person_profile_id");
CREATE INDEX "users_organization_id_is_active_idx" ON "users"("organization_id", "is_active");
CREATE INDEX "users_organization_id_is_locked_idx" ON "users"("organization_id", "is_locked");
CREATE INDEX "users_organization_id_category_idx" ON "users"("organization_id", "category");
CREATE INDEX "users_organization_id_created_at_idx" ON "users"("organization_id", "created_at");
CREATE INDEX "users_locked_until_idx" ON "users"("locked_until");
CREATE UNIQUE INDEX "users_organization_id_id_key" ON "users"("organization_id", "id");
CREATE UNIQUE INDEX "users_organization_id_employee_number_key" ON "users"("organization_id", "employee_number");
CREATE UNIQUE INDEX "users_organization_id_person_profile_id_key" ON "users"("organization_id", "person_profile_id");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "person_profiles_organization_id_profile_type_idx" ON "person_profiles"("organization_id", "profile_type");

-- CreateIndex
CREATE INDEX "person_profiles_organization_id_branch_id_idx" ON "person_profiles"("organization_id", "branch_id");

-- CreateIndex
CREATE UNIQUE INDEX "person_profiles_organization_id_profile_type_reference_code_key" ON "person_profiles"("organization_id", "profile_type", "reference_code");

-- CreateIndex
CREATE UNIQUE INDEX "person_profiles_organization_id_id_key" ON "person_profiles"("organization_id", "id");

-- CreateIndex
CREATE INDEX "guardian_student_links_student_profile_id_idx" ON "guardian_student_links"("student_profile_id");

-- Task 008 constraints and reference data.
CREATE TRIGGER "users_email_normalized_insert"
BEFORE INSERT ON "users"
WHEN NEW."email" <> lower(NEW."email")
  OR length(NEW."email") < 3
  OR length(NEW."email") > 320
  OR NEW."email" NOT LIKE '%_@_%._%'
BEGIN
    SELECT RAISE(ABORT, 'users.email must be a normalized email address');
END;

CREATE TRIGGER "users_email_normalized_update"
BEFORE UPDATE OF "email" ON "users"
WHEN NEW."email" <> lower(NEW."email")
  OR length(NEW."email") < 3
  OR length(NEW."email") > 320
  OR NEW."email" NOT LIKE '%_@_%._%'
BEGIN
    SELECT RAISE(ABORT, 'users.email must be a normalized email address');
END;

CREATE TRIGGER "users_username_normalized_insert"
BEFORE INSERT ON "users"
WHEN NEW."username" IS NOT NULL
  AND (
    NEW."username" <> lower(NEW."username")
    OR length(NEW."username") < 3
    OR length(NEW."username") > 64
    OR NEW."username" GLOB '*[^a-z0-9_.-]*'
  )
BEGIN
    SELECT RAISE(ABORT, 'users.username must be a normalized local username');
END;

CREATE TRIGGER "users_username_normalized_update"
BEFORE UPDATE OF "username" ON "users"
WHEN NEW."username" IS NOT NULL
  AND (
    NEW."username" <> lower(NEW."username")
    OR length(NEW."username") < 3
    OR length(NEW."username") > 64
    OR NEW."username" GLOB '*[^a-z0-9_.-]*'
  )
BEGIN
    SELECT RAISE(ABORT, 'users.username must be a normalized local username');
END;

CREATE TRIGGER "users_category_check_insert"
BEFORE INSERT ON "users"
WHEN NEW."category" NOT IN (
  'SYSTEM_ADMIN', 'ORG_ADMIN', 'BRANCH_MANAGER', 'PRINCIPAL', 'ADMIN_STAFF',
  'TEACHER', 'ACCOUNTANT', 'STUDENT_AFFAIRS', 'LIBRARIAN', 'STUDENT', 'GUARDIAN', 'AUDITOR'
)
BEGIN
    SELECT RAISE(ABORT, 'users.category is invalid');
END;

CREATE TRIGGER "users_category_check_update"
BEFORE UPDATE OF "category" ON "users"
WHEN NEW."category" NOT IN (
  'SYSTEM_ADMIN', 'ORG_ADMIN', 'BRANCH_MANAGER', 'PRINCIPAL', 'ADMIN_STAFF',
  'TEACHER', 'ACCOUNTANT', 'STUDENT_AFFAIRS', 'LIBRARIAN', 'STUDENT', 'GUARDIAN', 'AUDITOR'
)
BEGIN
    SELECT RAISE(ABORT, 'users.category is invalid');
END;

CREATE TRIGGER "users_password_hash_check"
BEFORE INSERT ON "users"
WHEN length(NEW."password_hash") < 20
BEGIN
    SELECT RAISE(ABORT, 'users.password_hash is invalid');
END;

CREATE TRIGGER "users_failed_login_check"
BEFORE UPDATE OF "failed_login_count" ON "users"
WHEN NEW."failed_login_count" < 0
BEGIN
    SELECT RAISE(ABORT, 'users.failed_login_count must be non-negative');
END;

CREATE TRIGGER "users_lock_state_check"
BEFORE INSERT ON "users"
WHEN NEW."is_locked" = 1 AND NEW."locked_at" IS NULL
BEGIN
    SELECT RAISE(ABORT, 'users.locked_at is required for a locked account');
END;

CREATE TRIGGER "users_lock_state_update"
BEFORE UPDATE OF "is_locked", "locked_at" ON "users"
WHEN NEW."is_locked" = 1 AND NEW."locked_at" IS NULL
BEGIN
    SELECT RAISE(ABORT, 'users.locked_at is required for a locked account');
END;

CREATE TRIGGER "permissions_code_format_check"
BEFORE INSERT ON "permissions"
WHEN NEW."code" <> lower(NEW."code")
  OR length(NEW."code") < 3
  OR NEW."code" NOT GLOB '[a-z]*'
  OR NEW."code" GLOB '*[^a-z0-9_.-]*'
  OR NEW."action" NOT IN ('view', 'create', 'update', 'delete', 'approve', 'export', 'manage')
  OR NEW."scope" NOT IN ('organization', 'branch')
BEGIN
    SELECT RAISE(ABORT, 'permissions.code, action, or scope is invalid');
END;

CREATE TRIGGER "person_profiles_type_check"
BEFORE INSERT ON "person_profiles"
WHEN NEW."profile_type" NOT IN ('STAFF', 'TEACHER', 'STUDENT', 'GUARDIAN')
  OR length(NEW."reference_code") < 1
  OR length(NEW."reference_code") > 64
BEGIN
    SELECT RAISE(ABORT, 'person_profiles profile type or reference code is invalid');
END;

CREATE TRIGGER "person_profiles_type_check_update"
BEFORE UPDATE OF "profile_type", "reference_code" ON "person_profiles"
WHEN NEW."profile_type" NOT IN ('STAFF', 'TEACHER', 'STUDENT', 'GUARDIAN')
  OR length(NEW."reference_code") < 1
  OR length(NEW."reference_code") > 64
BEGIN
    SELECT RAISE(ABORT, 'person_profiles profile type or reference code is invalid');
END;

CREATE TRIGGER "guardian_student_link_types_check"
BEFORE INSERT ON "guardian_student_links"
WHEN (
  SELECT "profile_type" FROM "person_profiles"
  WHERE "organization_id" = NEW."organization_id" AND "id" = NEW."guardian_profile_id"
) <> 'GUARDIAN'
OR (
  SELECT "profile_type" FROM "person_profiles"
  WHERE "organization_id" = NEW."organization_id" AND "id" = NEW."student_profile_id"
) <> 'STUDENT'
BEGIN
    SELECT RAISE(ABORT, 'guardian_student_links requires a guardian and a student profile');
END;

INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description") VALUES
  ('perm-security-user-lock', 'security.user.lock', 'security.user', 'manage', 'organization', 'Lock and unlock users', 'قفل وفتح المستخدمين', 'Manually lock or unlock local accounts'),
  ('perm-security-user-profile', 'security.user.profile', 'security.user', 'manage', 'organization', 'Link user profiles', 'ربط ملفات المستخدمين', 'Link local accounts to minimal staff, teacher, student, or guardian profiles'),
  ('perm-security-role-copy', 'security.role.copy', 'security.role', 'manage', 'organization', 'Copy roles', 'نسخ الأدوار', 'Copy a role configuration where safe'),
  ('perm-security-branch-manage', 'security.branch.manage', 'security.branch', 'manage', 'organization', 'Manage branch access', 'إدارة الوصول للفروع', 'Assign branch access and default branches');

UPDATE "permissions" SET "scope" = 'organization'
WHERE "code" IN (
  'security.user.view', 'security.user.create', 'security.user.update', 'security.user.deactivate',
  'security.user.manage', 'security.user.lock', 'security.user.profile',
  'security.role.manage', 'security.role.copy', 'security.session.manage', 'security.audit.view',
  'organization.view', 'security.branch.manage'
);

UPDATE "permissions" SET "scope" = 'branch'
WHERE "code" IN ('branch.view', 'attachment.view', 'attachment.create');

INSERT OR IGNORE INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
JOIN "permissions" p ON p."code" IN (
  'security.user.lock', 'security.user.profile', 'security.role.copy', 'security.branch.manage'
)
WHERE r."code" = 'administrator' AND r."is_system" = 1;
