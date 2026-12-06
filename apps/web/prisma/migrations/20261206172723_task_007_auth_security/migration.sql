-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT,
    "password_hash" TEXT NOT NULL,
    "password_changed_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "all_branches" BOOLEAN NOT NULL DEFAULT false,
    "failed_login_count" INTEGER NOT NULL DEFAULT 0,
    "locked_until" DATETIME,
    "last_login_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "users_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "roles" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "description" TEXT,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "roles_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "permissions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "module" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "description" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "user_roles" (
    "organization_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "role_id" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY ("organization_id", "user_id", "role_id"),
    CONSTRAINT "user_roles_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "user_roles_organization_id_user_id_fkey" FOREIGN KEY ("organization_id", "user_id") REFERENCES "users" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "user_roles_organization_id_role_id_fkey" FOREIGN KEY ("organization_id", "role_id") REFERENCES "roles" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "role_permissions" (
    "role_id" TEXT NOT NULL,
    "permission_id" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY ("role_id", "permission_id"),
    CONSTRAINT "role_permissions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "role_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permissions" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "user_branch_access" (
    "organization_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY ("organization_id", "user_id", "branch_id"),
    CONSTRAINT "user_branch_access_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "user_branch_access_organization_id_user_id_fkey" FOREIGN KEY ("organization_id", "user_id") REFERENCES "users" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "user_branch_access_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "csrf_token_hash" TEXT NOT NULL,
    "last_seen_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "idle_expires_at" DATETIME NOT NULL,
    "absolute_expires_at" DATETIME NOT NULL,
    "revoked_at" DATETIME,
    "revoked_reason" TEXT,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "sessions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "sessions_organization_id_user_id_fkey" FOREIGN KEY ("organization_id", "user_id") REFERENCES "users" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "login_attempts" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT,
    "user_id" TEXT,
    "email" TEXT NOT NULL,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "success" BOOLEAN NOT NULL,
    "failure_reason" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "password_reset_tokens" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" DATETIME NOT NULL,
    "used_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "password_reset_tokens_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "password_reset_tokens_organization_id_user_id_fkey" FOREIGN KEY ("organization_id", "user_id") REFERENCES "users" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_organization_id_is_active_idx" ON "users"("organization_id", "is_active");

-- CreateIndex
CREATE INDEX "users_locked_until_idx" ON "users"("locked_until");

-- CreateIndex
CREATE UNIQUE INDEX "users_organization_id_id_key" ON "users"("organization_id", "id");

-- CreateIndex
CREATE INDEX "roles_organization_id_is_active_idx" ON "roles"("organization_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "roles_organization_id_code_key" ON "roles"("organization_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "roles_organization_id_id_key" ON "roles"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "permissions_code_key" ON "permissions"("code");

-- CreateIndex
CREATE INDEX "permissions_module_action_idx" ON "permissions"("module", "action");

-- CreateIndex
CREATE INDEX "user_roles_role_id_idx" ON "user_roles"("role_id");

-- CreateIndex
CREATE INDEX "role_permissions_permission_id_idx" ON "role_permissions"("permission_id");

-- CreateIndex
CREATE INDEX "user_branch_access_branch_id_idx" ON "user_branch_access"("branch_id");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_token_hash_key" ON "sessions"("token_hash");

-- CreateIndex
CREATE INDEX "sessions_user_id_revoked_at_idx" ON "sessions"("user_id", "revoked_at");

-- CreateIndex
CREATE INDEX "sessions_organization_id_revoked_at_idx" ON "sessions"("organization_id", "revoked_at");

-- CreateIndex
CREATE INDEX "sessions_idle_expires_at_idx" ON "sessions"("idle_expires_at");

-- CreateIndex
CREATE INDEX "login_attempts_email_created_at_idx" ON "login_attempts"("email", "created_at");

-- CreateIndex
CREATE INDEX "login_attempts_organization_id_created_at_idx" ON "login_attempts"("organization_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "password_reset_tokens_token_hash_key" ON "password_reset_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "password_reset_tokens_user_id_expires_at_idx" ON "password_reset_tokens"("user_id", "expires_at");

-- Task 007 integrity constraints that Prisma's SQLite schema cannot express.
-- Users are normalized by the application; the database rejects obvious malformed rows.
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

CREATE TRIGGER "roles_code_format_check"
BEFORE INSERT ON "roles"
WHEN NEW."code" <> lower(NEW."code")
  OR length(NEW."code") < 2
  OR NEW."code" NOT GLOB '[a-z]*'
  OR NEW."code" GLOB '*[^a-z0-9_.-]*'
BEGIN
    SELECT RAISE(ABORT, 'roles.code must be a lowercase code');
END;

CREATE TRIGGER "roles_code_format_update"
BEFORE UPDATE OF "code" ON "roles"
WHEN NEW."code" <> lower(NEW."code")
  OR length(NEW."code") < 2
  OR NEW."code" NOT GLOB '[a-z]*'
  OR NEW."code" GLOB '*[^a-z0-9_.-]*'
BEGIN
    SELECT RAISE(ABORT, 'roles.code must be a lowercase code');
END;

CREATE TRIGGER "permissions_code_format_check"
BEFORE INSERT ON "permissions"
WHEN NEW."code" <> lower(NEW."code")
  OR length(NEW."code") < 3
  OR NEW."code" NOT GLOB '[a-z]*'
  OR NEW."code" GLOB '*[^a-z0-9_.-]*'
  OR NEW."action" NOT IN ('view', 'create', 'update', 'delete', 'approve', 'export', 'manage')
BEGIN
    SELECT RAISE(ABORT, 'permissions.code or action is invalid');
END;

CREATE TRIGGER "sessions_hash_check"
BEFORE INSERT ON "sessions"
WHEN length(NEW."token_hash") <> 64
  OR length(NEW."csrf_token_hash") <> 64
  OR NEW."idle_expires_at" > NEW."absolute_expires_at"
BEGIN
    SELECT RAISE(ABORT, 'sessions contains invalid hashes or expiry values');
END;

CREATE TRIGGER "sessions_hash_update_check"
BEFORE UPDATE OF "token_hash", "csrf_token_hash", "idle_expires_at", "absolute_expires_at" ON "sessions"
WHEN length(NEW."token_hash") <> 64
  OR length(NEW."csrf_token_hash") <> 64
  OR NEW."idle_expires_at" > NEW."absolute_expires_at"
BEGIN
    SELECT RAISE(ABORT, 'sessions contains invalid hashes or expiry values');
END;

CREATE TRIGGER "password_reset_token_hash_check"
BEFORE INSERT ON "password_reset_tokens"
WHEN length(NEW."token_hash") <> 64
BEGIN
    SELECT RAISE(ABORT, 'password reset token hash is invalid');
END;

-- Login attempts are security logs. Corrections must be new rows.
CREATE TRIGGER "login_attempts_no_update"
BEFORE UPDATE ON "login_attempts"
BEGIN
    SELECT RAISE(ABORT, 'login_attempts is append-only');
END;

CREATE TRIGGER "login_attempts_no_delete"
BEFORE DELETE ON "login_attempts"
BEGIN
    SELECT RAISE(ABORT, 'login_attempts is append-only');
END;

-- Stable permission reference data. Roles are organization-scoped and created at bootstrap.
INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "name_en", "name_ar", "description") VALUES
    ('perm-security-user-view', 'security.user.view', 'security.user', 'view', 'View users', 'عرض المستخدمين', 'View users and their non-secret account metadata'),
    ('perm-security-user-create', 'security.user.create', 'security.user', 'create', 'Create users', 'إنشاء المستخدمين', 'Create local user accounts'),
    ('perm-security-user-update', 'security.user.update', 'security.user', 'update', 'Update users', 'تحديث المستخدمين', 'Update user names and account metadata'),
    ('perm-security-user-deactivate', 'security.user.deactivate', 'security.user', 'manage', 'Activate or deactivate users', 'تنشيط أو تعطيل المستخدمين', 'Change account activation state'),
    ('perm-security-user-manage', 'security.user.manage', 'security.user', 'manage', 'Manage user roles and branch access', 'إدارة أدوار المستخدمين وفروعهم', 'Assign roles, branch access, and password recovery'),
    ('perm-security-role-manage', 'security.role.manage', 'security.role', 'manage', 'Manage roles', 'إدارة الأدوار', 'Create and update roles and their permissions'),
    ('perm-security-session-manage', 'security.session.manage', 'security.session', 'manage', 'Manage sessions', 'إدارة الجلسات', 'Review and revoke user sessions'),
    ('perm-security-audit-view', 'security.audit.view', 'security.audit', 'view', 'View security audit', 'عرض تدقيق الأمان', 'View security and administrative audit events'),
    ('perm-organization-view', 'organization.view', 'organization', 'view', 'View organization', 'عرض المؤسسة', 'View organization metadata'),
    ('perm-branch-view', 'branch.view', 'branch', 'view', 'View branches', 'عرض الفروع', 'View branches in the organization'),
    ('perm-attachment-view', 'attachment.view', 'attachment', 'view', 'View attachments', 'عرض المرفقات', 'Download organization and branch attachments'),
    ('perm-attachment-create', 'attachment.create', 'attachment', 'create', 'Create attachments', 'إنشاء المرفقات', 'Upload attachments in the organization or an authorized branch');
