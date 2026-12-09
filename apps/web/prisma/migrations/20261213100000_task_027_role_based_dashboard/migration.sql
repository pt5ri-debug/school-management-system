-- Task 027: role-based dashboard, department workspaces, and owner portal.
-- Additive migration. Existing preferences and business rows are preserved.

ALTER TABLE "user_preferences" ADD COLUMN "dashboard_preferences_json" TEXT NOT NULL DEFAULT '{}';

CREATE INDEX "user_preferences_organization_id_landing_page_idx" ON "user_preferences"("organization_id", "landing_page");
