-- CreateTable
CREATE TABLE "communication_settings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "require_announcement_approval" BOOLEAN NOT NULL DEFAULT true,
    "allow_parent_requests" BOOLEAN NOT NULL DEFAULT true,
    "allow_direct_messages" BOOLEAN NOT NULL DEFAULT false,
    "external_delivery_enabled" BOOLEAN NOT NULL DEFAULT false,
    "max_attachment_mb" INTEGER NOT NULL DEFAULT 10,
    "retention_days" INTEGER NOT NULL DEFAULT 365,
    "default_category" TEXT NOT NULL DEFAULT 'GENERAL',
    "announcement_prefix" TEXT NOT NULL DEFAULT 'ANN',
    "request_prefix" TEXT NOT NULL DEFAULT 'COM',
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "communication_settings_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "communication_settings_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "announcements" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT,
    "reference" TEXT NOT NULL,
    "title_en" TEXT NOT NULL,
    "title_ar" TEXT NOT NULL,
    "content_en" TEXT NOT NULL,
    "content_ar" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'GENERAL',
    "priority" TEXT NOT NULL DEFAULT 'NORMAL',
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "publish_at" DATETIME,
    "expires_at" DATETIME,
    "author_id" TEXT NOT NULL,
    "approved_by" TEXT,
    "submitted_at" DATETIME,
    "approved_at" DATETIME,
    "published_at" DATETIME,
    "cancelled_at" DATETIME,
    "archived_at" DATETIME,
    "rejection_reason" TEXT,
    "current_version" INTEGER NOT NULL DEFAULT 1,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "announcements_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "announcements_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "announcements_organization_id_author_id_fkey" FOREIGN KEY ("organization_id", "author_id") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "announcements_organization_id_approved_by_fkey" FOREIGN KEY ("organization_id", "approved_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "announcement_audiences" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "announcement_id" TEXT NOT NULL,
    "target_type" TEXT NOT NULL,
    "target_id" TEXT,
    "created_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "announcement_audiences_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "announcement_audiences_organization_id_announcement_id_fkey" FOREIGN KEY ("organization_id", "announcement_id") REFERENCES "announcements" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "announcement_revisions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "announcement_id" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "title_en" TEXT NOT NULL,
    "title_ar" TEXT NOT NULL,
    "content_en" TEXT NOT NULL,
    "content_ar" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "priority" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "edited_by" TEXT NOT NULL,
    "reason" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "announcement_revisions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "announcement_revisions_organization_id_announcement_id_fkey" FOREIGN KEY ("organization_id", "announcement_id") REFERENCES "announcements" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "announcement_status_history" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "announcement_id" TEXT NOT NULL,
    "from_status" TEXT,
    "to_status" TEXT NOT NULL,
    "reason" TEXT,
    "actor_id" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "announcement_status_history_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "announcement_status_history_organization_id_announcement_id_fkey" FOREIGN KEY ("organization_id", "announcement_id") REFERENCES "announcements" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "announcement_recipients" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "announcement_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "notification_id" TEXT,
    "delivered_at" DATETIME,
    "read_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "announcement_recipients_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "announcement_recipients_organization_id_announcement_id_fkey" FOREIGN KEY ("organization_id", "announcement_id") REFERENCES "announcements" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "announcement_recipients_organization_id_user_id_fkey" FOREIGN KEY ("organization_id", "user_id") REFERENCES "users" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "announcement_recipients_organization_id_notification_id_fkey" FOREIGN KEY ("organization_id", "notification_id") REFERENCES "attendance_notifications" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "announcement_attachments" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "announcement_id" TEXT NOT NULL,
    "attachment_id" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "announcement_attachments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "announcement_attachments_organization_id_announcement_id_fkey" FOREIGN KEY ("organization_id", "announcement_id") REFERENCES "announcements" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "announcement_attachments_organization_id_attachment_id_fkey" FOREIGN KEY ("organization_id", "attachment_id") REFERENCES "attachments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "communication_templates" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'GENERAL',
    "subject_en" TEXT NOT NULL,
    "subject_ar" TEXT NOT NULL,
    "body_en" TEXT NOT NULL,
    "body_ar" TEXT NOT NULL,
    "variables" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "communication_templates_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "communication_events" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "academic_calendar_event_id" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'EVENT',
    "location" TEXT,
    "organizer_user_id" TEXT NOT NULL,
    "publication_status" TEXT NOT NULL DEFAULT 'DRAFT',
    "reminder_at" DATETIME,
    "reminder_sent_at" DATETIME,
    "published_at" DATETIME,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "communication_events_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "communication_events_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "communication_events_organization_id_academic_calendar_event_id_fkey" FOREIGN KEY ("organization_id", "academic_calendar_event_id") REFERENCES "academic_calendar_events" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "communication_events_organization_id_organizer_user_id_fkey" FOREIGN KEY ("organization_id", "organizer_user_id") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "communication_event_audiences" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "target_type" TEXT NOT NULL,
    "target_id" TEXT,
    "created_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "communication_event_audiences_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "communication_event_audiences_organization_id_event_id_fkey" FOREIGN KEY ("organization_id", "event_id") REFERENCES "communication_events" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "communication_event_attachments" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "attachment_id" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "communication_event_attachments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "communication_event_attachments_organization_id_event_id_fkey" FOREIGN KEY ("organization_id", "event_id") REFERENCES "communication_events" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "communication_event_attachments_organization_id_attachment_id_fkey" FOREIGN KEY ("organization_id", "attachment_id") REFERENCES "attachments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "communication_requests" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "request_number" TEXT NOT NULL,
    "requester_id" TEXT NOT NULL,
    "student_id" TEXT,
    "category" TEXT NOT NULL DEFAULT 'GENERAL',
    "subject" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "priority" TEXT NOT NULL DEFAULT 'NORMAL',
    "status" TEXT NOT NULL DEFAULT 'SUBMITTED',
    "assigned_department_id" TEXT,
    "assigned_user_id" TEXT,
    "submitted_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "responded_at" DATETIME,
    "resolved_at" DATETIME,
    "closed_at" DATETIME,
    "resolution_notes" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "communication_requests_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "communication_requests_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "communication_requests_organization_id_requester_id_fkey" FOREIGN KEY ("organization_id", "requester_id") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "communication_requests_organization_id_student_id_fkey" FOREIGN KEY ("organization_id", "student_id") REFERENCES "students" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "communication_requests_organization_id_assigned_department_id_fkey" FOREIGN KEY ("organization_id", "assigned_department_id") REFERENCES "hr_departments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "communication_requests_organization_id_assigned_user_id_fkey" FOREIGN KEY ("organization_id", "assigned_user_id") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "communication_request_messages" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "request_id" TEXT NOT NULL,
    "author_id" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "is_internal" BOOLEAN NOT NULL DEFAULT false,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "communication_request_messages_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "communication_request_messages_organization_id_request_id_fkey" FOREIGN KEY ("organization_id", "request_id") REFERENCES "communication_requests" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "communication_request_status_history" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "request_id" TEXT NOT NULL,
    "from_status" TEXT,
    "to_status" TEXT NOT NULL,
    "reason" TEXT,
    "actor_id" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "communication_request_status_history_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "communication_request_status_history_organization_id_request_id_fkey" FOREIGN KEY ("organization_id", "request_id") REFERENCES "communication_requests" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "communication_request_attachments" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "request_id" TEXT NOT NULL,
    "attachment_id" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "communication_request_attachments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "communication_request_attachments_organization_id_request_id_fkey" FOREIGN KEY ("organization_id", "request_id") REFERENCES "communication_requests" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "communication_request_attachments_organization_id_attachment_id_fkey" FOREIGN KEY ("organization_id", "attachment_id") REFERENCES "attachments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "communication_notification_preferences" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "communication_notification_preferences_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "communication_notification_preferences_organization_id_user_id_fkey" FOREIGN KEY ("organization_id", "user_id") REFERENCES "users" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_attendance_notifications" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT,
    "user_id" TEXT NOT NULL,
    "student_id" TEXT,
    "type" TEXT NOT NULL,
    "title_en" TEXT NOT NULL,
    "title_ar" TEXT NOT NULL,
    "body_en" TEXT NOT NULL,
    "body_ar" TEXT NOT NULL,
    "entity_type" TEXT,
    "entity_id" TEXT,
    "dedupe_key" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'UNREAD',
    "read_at" DATETIME,
    "category" TEXT NOT NULL DEFAULT 'GENERAL',
    "priority" TEXT NOT NULL DEFAULT 'NORMAL',
    "source_module" TEXT,
    "action_url" TEXT,
    "expires_at" DATETIME,
    "archived_at" DATETIME,
    "external_state" TEXT NOT NULL DEFAULT 'NOT_ATTEMPTED',
    "external_attempted_at" DATETIME,
    "external_confirmed_at" DATETIME,
    "external_failed_at" DATETIME,
    "external_error" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "attendance_notifications_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "attendance_notifications_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "attendance_notifications_organization_id_user_id_fkey" FOREIGN KEY ("organization_id", "user_id") REFERENCES "users" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "attendance_notifications_organization_id_student_id_fkey" FOREIGN KEY ("organization_id", "student_id") REFERENCES "students" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_attendance_notifications" ("body_ar", "body_en", "branch_id", "created_at", "dedupe_key", "entity_id", "entity_type", "id", "organization_id", "read_at", "status", "student_id", "title_ar", "title_en", "type", "user_id") SELECT "body_ar", "body_en", "branch_id", "created_at", "dedupe_key", "entity_id", "entity_type", "id", "organization_id", "read_at", "status", "student_id", "title_ar", "title_en", "type", "user_id" FROM "attendance_notifications";
DROP TABLE "attendance_notifications";
ALTER TABLE "new_attendance_notifications" RENAME TO "attendance_notifications";
CREATE INDEX "attendance_notifications_organization_id_user_id_status_created_at_idx" ON "attendance_notifications"("organization_id", "user_id", "status", "created_at");
CREATE INDEX "attendance_notifications_organization_id_user_id_category_created_at_idx" ON "attendance_notifications"("organization_id", "user_id", "category", "created_at");
CREATE INDEX "attendance_notifications_organization_id_student_id_created_at_idx" ON "attendance_notifications"("organization_id", "student_id", "created_at");
CREATE UNIQUE INDEX "attendance_notifications_organization_id_id_key" ON "attendance_notifications"("organization_id", "id");
CREATE UNIQUE INDEX "attendance_notifications_organization_id_user_id_dedupe_key_key" ON "attendance_notifications"("organization_id", "user_id", "dedupe_key");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "communication_settings_organization_id_branch_id_key" ON "communication_settings"("organization_id", "branch_id");

-- CreateIndex
CREATE UNIQUE INDEX "communication_settings_organization_id_id_key" ON "communication_settings"("organization_id", "id");

-- CreateIndex
CREATE INDEX "announcements_organization_id_branch_id_status_publish_at_idx" ON "announcements"("organization_id", "branch_id", "status", "publish_at");

-- CreateIndex
CREATE INDEX "announcements_organization_id_category_status_idx" ON "announcements"("organization_id", "category", "status");

-- CreateIndex
CREATE UNIQUE INDEX "announcements_organization_id_reference_key" ON "announcements"("organization_id", "reference");

-- CreateIndex
CREATE UNIQUE INDEX "announcements_organization_id_id_key" ON "announcements"("organization_id", "id");

-- CreateIndex
CREATE INDEX "announcement_audiences_organization_id_announcement_id_idx" ON "announcement_audiences"("organization_id", "announcement_id");

-- CreateIndex
CREATE INDEX "announcement_audiences_organization_id_target_type_target_id_idx" ON "announcement_audiences"("organization_id", "target_type", "target_id");

-- CreateIndex
CREATE INDEX "announcement_revisions_organization_id_announcement_id_created_at_idx" ON "announcement_revisions"("organization_id", "announcement_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "announcement_revisions_organization_id_announcement_id_version_key" ON "announcement_revisions"("organization_id", "announcement_id", "version");

-- CreateIndex
CREATE INDEX "announcement_status_history_organization_id_announcement_id_created_at_idx" ON "announcement_status_history"("organization_id", "announcement_id", "created_at");

-- CreateIndex
CREATE INDEX "announcement_recipients_organization_id_user_id_created_at_idx" ON "announcement_recipients"("organization_id", "user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "announcement_recipients_organization_id_announcement_id_user_id_key" ON "announcement_recipients"("organization_id", "announcement_id", "user_id");

-- CreateIndex
CREATE INDEX "announcement_attachments_organization_id_attachment_id_idx" ON "announcement_attachments"("organization_id", "attachment_id");

-- CreateIndex
CREATE UNIQUE INDEX "announcement_attachments_organization_id_announcement_id_attachment_id_key" ON "announcement_attachments"("organization_id", "announcement_id", "attachment_id");

-- CreateIndex
CREATE INDEX "communication_templates_organization_id_category_is_active_idx" ON "communication_templates"("organization_id", "category", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "communication_templates_organization_id_code_key" ON "communication_templates"("organization_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "communication_templates_organization_id_id_key" ON "communication_templates"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "communication_events_academic_calendar_event_id_key" ON "communication_events"("academic_calendar_event_id");

-- CreateIndex
CREATE INDEX "communication_events_organization_id_branch_id_publication_status_reminder_at_idx" ON "communication_events"("organization_id", "branch_id", "publication_status", "reminder_at");

-- CreateIndex
CREATE UNIQUE INDEX "communication_events_organization_id_id_key" ON "communication_events"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "communication_events_organization_id_academic_calendar_event_id_key" ON "communication_events"("organization_id", "academic_calendar_event_id");

-- CreateIndex
CREATE INDEX "communication_event_audiences_organization_id_event_id_idx" ON "communication_event_audiences"("organization_id", "event_id");

-- CreateIndex
CREATE INDEX "communication_event_attachments_organization_id_attachment_id_idx" ON "communication_event_attachments"("organization_id", "attachment_id");

-- CreateIndex
CREATE UNIQUE INDEX "communication_event_attachments_organization_id_event_id_attachment_id_key" ON "communication_event_attachments"("organization_id", "event_id", "attachment_id");

-- CreateIndex
CREATE INDEX "communication_requests_organization_id_branch_id_status_submitted_at_idx" ON "communication_requests"("organization_id", "branch_id", "status", "submitted_at");

-- CreateIndex
CREATE INDEX "communication_requests_organization_id_requester_id_submitted_at_idx" ON "communication_requests"("organization_id", "requester_id", "submitted_at");

-- CreateIndex
CREATE INDEX "communication_requests_organization_id_assigned_user_id_status_idx" ON "communication_requests"("organization_id", "assigned_user_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "communication_requests_organization_id_request_number_key" ON "communication_requests"("organization_id", "request_number");

-- CreateIndex
CREATE UNIQUE INDEX "communication_requests_organization_id_id_key" ON "communication_requests"("organization_id", "id");

-- CreateIndex
CREATE INDEX "communication_request_messages_organization_id_request_id_created_at_idx" ON "communication_request_messages"("organization_id", "request_id", "created_at");

-- CreateIndex
CREATE INDEX "communication_request_status_history_organization_id_request_id_created_at_idx" ON "communication_request_status_history"("organization_id", "request_id", "created_at");

-- CreateIndex
CREATE INDEX "communication_request_attachments_organization_id_attachment_id_idx" ON "communication_request_attachments"("organization_id", "attachment_id");

-- CreateIndex
CREATE UNIQUE INDEX "communication_request_attachments_organization_id_request_id_attachment_id_key" ON "communication_request_attachments"("organization_id", "request_id", "attachment_id");

-- CreateIndex
CREATE INDEX "communication_notification_preferences_organization_id_user_id_idx" ON "communication_notification_preferences"("organization_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "communication_notification_preferences_organization_id_user_id_category_key" ON "communication_notification_preferences"("organization_id", "user_id", "category");

-- CreateIndex
CREATE UNIQUE INDEX "academic_calendar_events_organization_id_id_key" ON "academic_calendar_events"("organization_id", "id");


-- ---------------------------------------------------------------------------
-- Task 021 append-only and publication guards.
-- ---------------------------------------------------------------------------
CREATE TRIGGER "communication_announcement_revisions_no_update"
BEFORE UPDATE ON "announcement_revisions"
BEGIN SELECT RAISE(ABORT, 'announcement revisions are append-only'); END;

CREATE TRIGGER "communication_announcement_revisions_no_delete"
BEFORE DELETE ON "announcement_revisions"
BEGIN SELECT RAISE(ABORT, 'announcement revisions are append-only'); END;

CREATE TRIGGER "communication_announcement_status_no_update"
BEFORE UPDATE ON "announcement_status_history"
BEGIN SELECT RAISE(ABORT, 'announcement status history is append-only'); END;

CREATE TRIGGER "communication_announcement_status_no_delete"
BEFORE DELETE ON "announcement_status_history"
BEGIN SELECT RAISE(ABORT, 'announcement status history is append-only'); END;

CREATE TRIGGER "communication_published_announcement_no_delete"
BEFORE DELETE ON "announcements"
WHEN OLD."published_at" IS NOT NULL
BEGIN SELECT RAISE(ABORT, 'published announcements cannot be deleted'); END;

CREATE TRIGGER "communication_request_status_no_update"
BEFORE UPDATE ON "communication_request_status_history"
BEGIN SELECT RAISE(ABORT, 'communication request status history is append-only'); END;

CREATE TRIGGER "communication_request_status_no_delete"
BEFORE DELETE ON "communication_request_status_history"
BEGIN SELECT RAISE(ABORT, 'communication request status history is append-only'); END;

-- ---------------------------------------------------------------------------
-- Task 021 permissions. Administrators receive all codes; staff receive the
-- self-service and requester-facing subset. Custom roles can be extended later.
-- ---------------------------------------------------------------------------
INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description") VALUES
('perm-communications-dashboard-view','communications.dashboard.view','communications.dashboard','view','organization','View communications dashboard','عرض لوحة الاتصالات','View announcement, notification, request, and event summaries.'),
('perm-communications-announcement-view','communications.announcement.view','communications.announcement','view','branch','View announcements','عرض الإعلانات','View authorized announcements and publication history.'),
('perm-communications-announcement-create','communications.announcement.create','communications.announcement','create','branch','Create announcements','إنشاء الإعلانات','Create draft announcements.'),
('perm-communications-announcement-edit','communications.announcement.edit','communications.announcement','manage','branch','Edit draft announcements','تعديل مسودات الإعلانات','Edit draft or returned announcements.'),
('perm-communications-announcement-submit','communications.announcement.submit','communications.announcement','manage','branch','Submit announcements for approval','إرسال الإعلانات للاعتماد','Submit announcements for review and approval.'),
('perm-communications-announcement-approve','communications.announcement.approve','communications.announcement','approve','branch','Approve announcements','اعتماد الإعلانات','Approve or reject submitted announcements.'),
('perm-communications-announcement-publish','communications.announcement.publish','communications.announcement','manage','branch','Publish announcements','نشر الإعلانات','Publish, schedule, and cancel announcements.'),
('perm-communications-announcement-cancel','communications.announcement.cancel','communications.announcement','approve','branch','Cancel announcements','إلغاء الإعلانات','Cancel published or scheduled announcements with a reason.'),
('perm-communications-audience-manage','communications.audience.manage','communications.audience','manage','branch','Manage communication audiences','إدارةجمهور الاتصالات','Select and validate announcement and event audiences.'),
('perm-communications-template-manage','communications.template.manage','communications.template','manage','organization','Manage communication templates','إدارة قوالب الاتصالات','Create and edit bilingual communication templates.'),
('perm-communications-notification-send','communications.notification.send','communications.notification','create','branch','Send internal notifications','إرسال الإشعارات الداخلية','Send authorized internal notifications to selected users.'),
('perm-communications-report-view','communications.report.view','communications.report','view','organization','View communication reports','عرض تقارير الاتصالات','View delivery, read, announcement, and request reports.'),
('perm-communications-report-export','communications.report.export','communications.report','export','organization','Export communication reports','تصدير تقارير الاتصالات','Export authorized communication reports.'),
('perm-communications-request-view','communications.request.view','communications.request','view','branch','View communication requests','عرض طلبات التواصل','View authorized parent, student, and staff communication requests.'),
('perm-communications-request-create','communications.request.create','communications.request','create','branch','Create communication requests','إنشاء طلبات التواصل','Submit parent, student, and staff communication requests.'),
('perm-communications-request-manage','communications.request.manage','communications.request','manage','branch','Manage communication requests','إدارة طلبات التواصل','Create and update communication requests.'),
('perm-communications-request-assign','communications.request.assign','communications.request','manage','branch','Assign communication requests','إسناد طلبات التواصل','Assign or transfer communication requests.'),
('perm-communications-request-respond','communications.request.respond','communications.request','manage','branch','Respond to communication requests','الرد على طلبات التواصل','Respond, resolve, and close communication requests.'),
('perm-communications-event-manage','communications.event.manage','communications.event','manage','branch','Manage communication events','إدارة مناسبات الاتصالات','Create and publish school events, meetings, and reminders.'),
('perm-communications-audit-view','communications.audit.view','communications.audit','view','organization','View communication audit history','عرض سجل تدقيق الاتصالات','View communication audit events and publication history.'),
('perm-communications-settings-manage','communications.settings.manage','communications.settings','manage','branch','Manage communication settings','إدارة إعدادات الاتصالات','Configure approvals, retention, attachments, and optional delivery settings.'),
('perm-communications-attachment-view','communications.attachment.view','communications.attachment','view','branch','View communication attachments','عرض مرفقات الاتصالات','Download authorized announcement, event, and request attachments.');

INSERT OR IGNORE INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
CROSS JOIN "permissions" p
WHERE r."code" IN ('ADMIN', 'administrator')
  AND p."code" LIKE 'communications.%';

INSERT OR IGNORE INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
CROSS JOIN "permissions" p
WHERE r."code" IN ('staff', 'TEACHER', 'teacher')
  AND p."code" IN (
    'communications.announcement.view',
    'communications.request.view',
    'communications.request.create',
    'communications.attachment.view'
  );
