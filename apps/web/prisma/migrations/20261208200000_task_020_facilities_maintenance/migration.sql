-- CreateTable
CREATE TABLE "facility_types" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "facility_types_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "facilities" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "facility_type_id" TEXT NOT NULL,
    "parent_id" TEXT,
    "classroom_id" TEXT,
    "building" TEXT,
    "floor" TEXT,
    "zone" TEXT,
    "room_number" TEXT,
    "location" TEXT,
    "capacity" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'AVAILABLE',
    "department_id" TEXT,
    "responsible_employee_id" TEXT,
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "facilities_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "facilities_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "facilities_organization_id_facility_type_id_fkey" FOREIGN KEY ("organization_id", "facility_type_id") REFERENCES "facility_types" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "facilities_organization_id_branch_id_parent_id_fkey" FOREIGN KEY ("organization_id", "branch_id", "parent_id") REFERENCES "facilities" ("organization_id", "branch_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "facilities_organization_id_branch_id_classroom_id_fkey" FOREIGN KEY ("organization_id", "branch_id", "classroom_id") REFERENCES "classrooms" ("organization_id", "branch_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "facilities_organization_id_department_id_fkey" FOREIGN KEY ("organization_id", "department_id") REFERENCES "hr_departments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "facilities_organization_id_responsible_employee_id_fkey" FOREIGN KEY ("organization_id", "responsible_employee_id") REFERENCES "hr_employees" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "facility_components" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "facility_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "component_type" TEXT NOT NULL,
    "fixed_asset_id" TEXT,
    "installation_date" DATETIME,
    "manufacturer" TEXT,
    "model" TEXT,
    "serial_number" TEXT,
    "status" TEXT NOT NULL DEFAULT 'OPERATIONAL',
    "inspection_requirements" TEXT,
    "warranty_start" DATETIME,
    "warranty_end" DATETIME,
    "notes" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "facility_components_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "facility_components_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "facility_components_organization_id_branch_id_facility_id_fkey" FOREIGN KEY ("organization_id", "branch_id", "facility_id") REFERENCES "facilities" ("organization_id", "branch_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "facility_components_organization_id_fixed_asset_id_fkey" FOREIGN KEY ("organization_id", "fixed_asset_id") REFERENCES "fixed_assets" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "facility_restrictions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "facility_id" TEXT NOT NULL,
    "component_id" TEXT,
    "restriction_type" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "starts_at" DATETIME NOT NULL,
    "ends_at" DATETIME,
    "recorded_by" TEXT NOT NULL,
    "cleared_by" TEXT,
    "cleared_at" DATETIME,
    "clearance_reason" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "facility_restrictions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "facility_restrictions_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "facility_restrictions_organization_id_branch_id_facility_id_fkey" FOREIGN KEY ("organization_id", "branch_id", "facility_id") REFERENCES "facilities" ("organization_id", "branch_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "facility_restrictions_organization_id_branch_id_component_id_fkey" FOREIGN KEY ("organization_id", "branch_id", "component_id") REFERENCES "facility_components" ("organization_id", "branch_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "facility_downtime" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "facility_id" TEXT NOT NULL,
    "work_order_id" TEXT,
    "start_at" DATETIME NOT NULL,
    "end_at" DATETIME,
    "reason" TEXT NOT NULL,
    "operational_impact" TEXT,
    "responsible_user_id" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "facility_downtime_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "facility_downtime_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "facility_downtime_organization_id_branch_id_facility_id_fkey" FOREIGN KEY ("organization_id", "branch_id", "facility_id") REFERENCES "facilities" ("organization_id", "branch_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "facility_downtime_organization_id_work_order_id_fkey" FOREIGN KEY ("organization_id", "work_order_id") REFERENCES "work_orders" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "maintenance_categories" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "is_safety_critical" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "maintenance_categories_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "maintenance_priorities" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "level" INTEGER NOT NULL,
    "color" TEXT,
    "response_hours" INTEGER,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "maintenance_priorities_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "maintenance_teams" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "supervisor_employee_id" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "maintenance_teams_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "maintenance_teams_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "maintenance_teams_organization_id_supervisor_employee_id_fkey" FOREIGN KEY ("organization_id", "supervisor_employee_id") REFERENCES "hr_employees" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "maintenance_team_members" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "team_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "member_role" TEXT NOT NULL DEFAULT 'TECHNICIAN',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "maintenance_team_members_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "maintenance_team_members_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "maintenance_team_members_organization_id_branch_id_team_id_fkey" FOREIGN KEY ("organization_id", "branch_id", "team_id") REFERENCES "maintenance_teams" ("organization_id", "branch_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "maintenance_team_members_organization_id_employee_id_fkey" FOREIGN KEY ("organization_id", "employee_id") REFERENCES "hr_employees" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "maintenance_settings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "currency_code" TEXT NOT NULL,
    "request_prefix" TEXT NOT NULL DEFAULT 'MREQ',
    "work_order_prefix" TEXT NOT NULL DEFAULT 'MWO',
    "plan_prefix" TEXT NOT NULL DEFAULT 'PMP',
    "inspection_prefix" TEXT NOT NULL DEFAULT 'INS',
    "contract_prefix" TEXT NOT NULL DEFAULT 'MCON',
    "default_response_hours" INTEGER NOT NULL DEFAULT 24,
    "default_completion_days" INTEGER NOT NULL DEFAULT 3,
    "require_separate_approver" BOOLEAN NOT NULL DEFAULT true,
    "allow_self_approval" BOOLEAN NOT NULL DEFAULT false,
    "safety_verification_required" BOOLEAN NOT NULL DEFAULT true,
    "auto_generate_preventive" BOOLEAN NOT NULL DEFAULT true,
    "preventive_horizon_days" INTEGER NOT NULL DEFAULT 7,
    "notes" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "maintenance_settings_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "maintenance_settings_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "maintenance_requests" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "request_number" TEXT NOT NULL,
    "facility_id" TEXT NOT NULL,
    "component_id" TEXT,
    "fixed_asset_id" TEXT,
    "requested_by_employee_id" TEXT NOT NULL,
    "request_date" DATETIME NOT NULL,
    "category_id" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "location" TEXT,
    "priority_id" TEXT NOT NULL,
    "operational_impact" TEXT,
    "safety_risk" BOOLEAN NOT NULL DEFAULT false,
    "preferred_service_date" DATETIME,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "submitted_at" DATETIME,
    "reviewed_by" TEXT,
    "reviewed_at" DATETIME,
    "approved_by" TEXT,
    "approved_at" DATETIME,
    "rejection_reason" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "maintenance_requests_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "maintenance_requests_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "maintenance_requests_organization_id_branch_id_facility_id_fkey" FOREIGN KEY ("organization_id", "branch_id", "facility_id") REFERENCES "facilities" ("organization_id", "branch_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "maintenance_requests_organization_id_branch_id_component_id_fkey" FOREIGN KEY ("organization_id", "branch_id", "component_id") REFERENCES "facility_components" ("organization_id", "branch_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "maintenance_requests_organization_id_fixed_asset_id_fkey" FOREIGN KEY ("organization_id", "fixed_asset_id") REFERENCES "fixed_assets" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "maintenance_requests_organization_id_requested_by_employee_id_fkey" FOREIGN KEY ("organization_id", "requested_by_employee_id") REFERENCES "hr_employees" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "maintenance_requests_organization_id_category_id_fkey" FOREIGN KEY ("organization_id", "category_id") REFERENCES "maintenance_categories" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "maintenance_requests_organization_id_priority_id_fkey" FOREIGN KEY ("organization_id", "priority_id") REFERENCES "maintenance_priorities" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "maintenance_request_history" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "request_id" TEXT NOT NULL,
    "from_status" TEXT,
    "to_status" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "reason" TEXT,
    "actor_id" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "maintenance_request_history_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "maintenance_request_history_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "maintenance_request_history_organization_id_request_id_fkey" FOREIGN KEY ("organization_id", "request_id") REFERENCES "maintenance_requests" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "work_orders" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "work_order_number" TEXT NOT NULL,
    "request_id" TEXT,
    "facility_id" TEXT,
    "component_id" TEXT,
    "fixed_asset_id" TEXT,
    "category_id" TEXT NOT NULL,
    "priority_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "team_id" TEXT,
    "assigned_employee_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "safety_critical" BOOLEAN NOT NULL DEFAULT false,
    "planned_start" DATETIME,
    "target_completion" DATETIME,
    "actual_start" DATETIME,
    "actual_completion" DATETIME,
    "instructions" TEXT,
    "completion_notes" TEXT,
    "inspection_result" TEXT,
    "verified_by" TEXT,
    "verified_at" DATETIME,
    "closed_by" TEXT,
    "closed_at" DATETIME,
    "cancelled_reason" TEXT,
    "reopened_count" INTEGER NOT NULL DEFAULT 0,
    "estimated_cost_minor" INTEGER NOT NULL DEFAULT 0,
    "actual_cost_minor" INTEGER NOT NULL DEFAULT 0,
    "currency_code" TEXT NOT NULL,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "work_orders_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "work_orders_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "work_orders_organization_id_request_id_fkey" FOREIGN KEY ("organization_id", "request_id") REFERENCES "maintenance_requests" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "work_orders_organization_id_branch_id_facility_id_fkey" FOREIGN KEY ("organization_id", "branch_id", "facility_id") REFERENCES "facilities" ("organization_id", "branch_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "work_orders_organization_id_branch_id_component_id_fkey" FOREIGN KEY ("organization_id", "branch_id", "component_id") REFERENCES "facility_components" ("organization_id", "branch_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "work_orders_organization_id_fixed_asset_id_fkey" FOREIGN KEY ("organization_id", "fixed_asset_id") REFERENCES "fixed_assets" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "work_orders_organization_id_category_id_fkey" FOREIGN KEY ("organization_id", "category_id") REFERENCES "maintenance_categories" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "work_orders_organization_id_priority_id_fkey" FOREIGN KEY ("organization_id", "priority_id") REFERENCES "maintenance_priorities" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "work_orders_organization_id_branch_id_team_id_fkey" FOREIGN KEY ("organization_id", "branch_id", "team_id") REFERENCES "maintenance_teams" ("organization_id", "branch_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "work_orders_organization_id_assigned_employee_id_fkey" FOREIGN KEY ("organization_id", "assigned_employee_id") REFERENCES "hr_employees" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "work_order_history" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "work_order_id" TEXT NOT NULL,
    "from_status" TEXT,
    "to_status" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "reason" TEXT,
    "actor_id" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "work_order_history_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "work_order_history_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "work_order_history_organization_id_work_order_id_fkey" FOREIGN KEY ("organization_id", "work_order_id") REFERENCES "work_orders" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "work_order_materials" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "work_order_id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "requested_quantity" INTEGER NOT NULL,
    "issued_quantity" INTEGER NOT NULL DEFAULT 0,
    "returned_quantity" INTEGER NOT NULL DEFAULT 0,
    "unit_cost_minor" INTEGER NOT NULL DEFAULT 0,
    "currency_code" TEXT,
    "stock_issue_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'REQUESTED',
    "notes" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "work_order_materials_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "work_order_materials_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "work_order_materials_organization_id_work_order_id_fkey" FOREIGN KEY ("organization_id", "work_order_id") REFERENCES "work_orders" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "work_order_materials_organization_id_item_id_fkey" FOREIGN KEY ("organization_id", "item_id") REFERENCES "inventory_items" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "work_order_materials_organization_id_stock_issue_id_fkey" FOREIGN KEY ("organization_id", "stock_issue_id") REFERENCES "stock_issues" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "preventive_plans" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "plan_number" TEXT NOT NULL,
    "facility_id" TEXT,
    "component_id" TEXT,
    "fixed_asset_id" TEXT,
    "category_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "task_description" TEXT NOT NULL,
    "frequency" TEXT NOT NULL,
    "interval_days" INTEGER,
    "last_completed_date" DATETIME,
    "next_due_date" DATETIME NOT NULL,
    "team_id" TEXT,
    "checklist_template_id" TEXT,
    "estimated_minutes" INTEGER,
    "required_materials_notes" TEXT,
    "approval_required" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "preventive_plans_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "preventive_plans_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "preventive_plans_organization_id_branch_id_facility_id_fkey" FOREIGN KEY ("organization_id", "branch_id", "facility_id") REFERENCES "facilities" ("organization_id", "branch_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "preventive_plans_organization_id_branch_id_component_id_fkey" FOREIGN KEY ("organization_id", "branch_id", "component_id") REFERENCES "facility_components" ("organization_id", "branch_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "preventive_plans_organization_id_fixed_asset_id_fkey" FOREIGN KEY ("organization_id", "fixed_asset_id") REFERENCES "fixed_assets" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "preventive_plans_organization_id_category_id_fkey" FOREIGN KEY ("organization_id", "category_id") REFERENCES "maintenance_categories" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "preventive_plans_organization_id_branch_id_team_id_fkey" FOREIGN KEY ("organization_id", "branch_id", "team_id") REFERENCES "maintenance_teams" ("organization_id", "branch_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "preventive_plans_organization_id_checklist_template_id_fkey" FOREIGN KEY ("organization_id", "checklist_template_id") REFERENCES "maintenance_checklist_templates" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "preventive_occurrences" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "plan_id" TEXT NOT NULL,
    "due_date" DATETIME NOT NULL,
    "work_order_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'GENERATED',
    "generated_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "preventive_occurrences_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "preventive_occurrences_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "preventive_occurrences_organization_id_plan_id_fkey" FOREIGN KEY ("organization_id", "plan_id") REFERENCES "preventive_plans" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "preventive_occurrences_organization_id_work_order_id_fkey" FOREIGN KEY ("organization_id", "work_order_id") REFERENCES "work_orders" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "maintenance_checklist_templates" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "checklist_type" TEXT NOT NULL,
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "maintenance_checklist_templates_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "maintenance_checklist_templates_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "maintenance_checklist_items" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "template_id" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "item_en" TEXT NOT NULL,
    "item_ar" TEXT NOT NULL,
    "expected_condition" TEXT,
    "safety_critical" BOOLEAN NOT NULL DEFAULT false,
    "photo_required" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "maintenance_checklist_items_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "maintenance_checklist_items_organization_id_template_id_fkey" FOREIGN KEY ("organization_id", "template_id") REFERENCES "maintenance_checklist_templates" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "maintenance_inspections" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "inspection_number" TEXT NOT NULL,
    "template_id" TEXT,
    "facility_id" TEXT,
    "component_id" TEXT,
    "fixed_asset_id" TEXT,
    "work_order_id" TEXT,
    "inspector_employee_id" TEXT NOT NULL,
    "inspection_date" DATETIME NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "overall_result" TEXT,
    "notes" TEXT,
    "completed_at" DATETIME,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "maintenance_inspections_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "maintenance_inspections_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "maintenance_inspections_organization_id_template_id_fkey" FOREIGN KEY ("organization_id", "template_id") REFERENCES "maintenance_checklist_templates" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "maintenance_inspections_organization_id_branch_id_facility_id_fkey" FOREIGN KEY ("organization_id", "branch_id", "facility_id") REFERENCES "facilities" ("organization_id", "branch_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "maintenance_inspections_organization_id_branch_id_component_id_fkey" FOREIGN KEY ("organization_id", "branch_id", "component_id") REFERENCES "facility_components" ("organization_id", "branch_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "maintenance_inspections_organization_id_fixed_asset_id_fkey" FOREIGN KEY ("organization_id", "fixed_asset_id") REFERENCES "fixed_assets" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "maintenance_inspections_organization_id_work_order_id_fkey" FOREIGN KEY ("organization_id", "work_order_id") REFERENCES "work_orders" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "maintenance_inspections_organization_id_inspector_employee_id_fkey" FOREIGN KEY ("organization_id", "inspector_employee_id") REFERENCES "hr_employees" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "maintenance_inspection_items" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "inspection_id" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "item_en" TEXT NOT NULL,
    "item_ar" TEXT NOT NULL,
    "expected_condition" TEXT,
    "actual_condition" TEXT,
    "result" TEXT NOT NULL,
    "safety_critical" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "attachment_id" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "maintenance_inspection_items_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "maintenance_inspection_items_organization_id_inspection_id_fkey" FOREIGN KEY ("organization_id", "inspection_id") REFERENCES "maintenance_inspections" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "maintenance_inspection_items_organization_id_attachment_id_fkey" FOREIGN KEY ("organization_id", "attachment_id") REFERENCES "attachments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "maintenance_contracts" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "contract_number" TEXT NOT NULL,
    "supplier_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "contract_type" TEXT NOT NULL,
    "start_date" DATETIME NOT NULL,
    "end_date" DATETIME NOT NULL,
    "coverage_details" TEXT,
    "response_hours" INTEGER,
    "service_frequency" TEXT,
    "renewal_status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "attachment_id" TEXT,
    "notes" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "maintenance_contracts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "maintenance_contracts_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "maintenance_contracts_organization_id_supplier_id_fkey" FOREIGN KEY ("organization_id", "supplier_id") REFERENCES "suppliers" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "maintenance_contracts_organization_id_attachment_id_fkey" FOREIGN KEY ("organization_id", "attachment_id") REFERENCES "attachments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "maintenance_contract_coverages" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "contract_id" TEXT NOT NULL,
    "facility_id" TEXT,
    "component_id" TEXT,
    "fixed_asset_id" TEXT,
    "notes" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "maintenance_contract_coverages_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "maintenance_contract_coverages_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "maintenance_contract_coverages_organization_id_contract_id_fkey" FOREIGN KEY ("organization_id", "contract_id") REFERENCES "maintenance_contracts" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "maintenance_contract_coverages_organization_id_branch_id_facility_id_fkey" FOREIGN KEY ("organization_id", "branch_id", "facility_id") REFERENCES "facilities" ("organization_id", "branch_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "maintenance_contract_coverages_organization_id_branch_id_component_id_fkey" FOREIGN KEY ("organization_id", "branch_id", "component_id") REFERENCES "facility_components" ("organization_id", "branch_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "maintenance_contract_coverages_organization_id_fixed_asset_id_fkey" FOREIGN KEY ("organization_id", "fixed_asset_id") REFERENCES "fixed_assets" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "contractor_services" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "work_order_id" TEXT NOT NULL,
    "supplier_id" TEXT NOT NULL,
    "contract_id" TEXT,
    "service_type" TEXT NOT NULL,
    "service_date" DATETIME NOT NULL,
    "quotation_minor" INTEGER,
    "actual_cost_minor" INTEGER,
    "currency_code" TEXT,
    "warranty_until" DATETIME,
    "evidence_attachment_id" TEXT,
    "review_status" TEXT NOT NULL DEFAULT 'PENDING',
    "review_notes" TEXT,
    "accepted_by" TEXT,
    "accepted_at" DATETIME,
    "created_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "contractor_services_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "contractor_services_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "contractor_services_organization_id_work_order_id_fkey" FOREIGN KEY ("organization_id", "work_order_id") REFERENCES "work_orders" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "contractor_services_organization_id_supplier_id_fkey" FOREIGN KEY ("organization_id", "supplier_id") REFERENCES "suppliers" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "contractor_services_organization_id_contract_id_fkey" FOREIGN KEY ("organization_id", "contract_id") REFERENCES "maintenance_contracts" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "contractor_services_organization_id_evidence_attachment_id_fkey" FOREIGN KEY ("organization_id", "evidence_attachment_id") REFERENCES "attachments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "maintenance_costs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "work_order_id" TEXT NOT NULL,
    "cost_type" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ESTIMATED',
    "amount_minor" INTEGER NOT NULL,
    "currency_code" TEXT NOT NULL,
    "supplier_id" TEXT,
    "reference" TEXT,
    "notes" TEXT,
    "incurred_date" DATETIME,
    "recorded_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "maintenance_costs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "maintenance_costs_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "maintenance_costs_organization_id_work_order_id_fkey" FOREIGN KEY ("organization_id", "work_order_id") REFERENCES "work_orders" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "maintenance_costs_organization_id_supplier_id_fkey" FOREIGN KEY ("organization_id", "supplier_id") REFERENCES "suppliers" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "maintenance_documents" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "attachment_id" TEXT NOT NULL,
    "document_type" TEXT NOT NULL,
    "notes" TEXT,
    "uploaded_by" TEXT NOT NULL,
    "work_order_id" TEXT,
    "inspection_id" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "maintenance_documents_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "maintenance_documents_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "maintenance_documents_organization_id_attachment_id_fkey" FOREIGN KEY ("organization_id", "attachment_id") REFERENCES "attachments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "maintenance_documents_organization_id_work_order_id_fkey" FOREIGN KEY ("organization_id", "work_order_id") REFERENCES "work_orders" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "maintenance_documents_organization_id_inspection_id_fkey" FOREIGN KEY ("organization_id", "inspection_id") REFERENCES "maintenance_inspections" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "maintenance_events" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "from_status" TEXT,
    "to_status" TEXT,
    "reason" TEXT,
    "actor_id" TEXT NOT NULL,
    "details" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "maintenance_events_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "maintenance_events_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "facility_types_organization_id_is_active_category_idx" ON "facility_types"("organization_id", "is_active", "category");

-- CreateIndex
CREATE UNIQUE INDEX "facility_types_organization_id_code_key" ON "facility_types"("organization_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "facility_types_organization_id_id_key" ON "facility_types"("organization_id", "id");

-- CreateIndex
CREATE INDEX "facilities_organization_id_branch_id_status_is_active_idx" ON "facilities"("organization_id", "branch_id", "status", "is_active");

-- CreateIndex
CREATE INDEX "facilities_organization_id_branch_id_facility_type_id_idx" ON "facilities"("organization_id", "branch_id", "facility_type_id");

-- CreateIndex
CREATE INDEX "facilities_organization_id_branch_id_parent_id_idx" ON "facilities"("organization_id", "branch_id", "parent_id");

-- CreateIndex
CREATE UNIQUE INDEX "facilities_organization_id_branch_id_code_key" ON "facilities"("organization_id", "branch_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "facilities_organization_id_branch_id_id_key" ON "facilities"("organization_id", "branch_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "facilities_organization_id_id_key" ON "facilities"("organization_id", "id");

-- CreateIndex
CREATE INDEX "facility_components_organization_id_branch_id_facility_id_status_idx" ON "facility_components"("organization_id", "branch_id", "facility_id", "status");

-- CreateIndex
CREATE INDEX "facility_components_organization_id_fixed_asset_id_idx" ON "facility_components"("organization_id", "fixed_asset_id");

-- CreateIndex
CREATE UNIQUE INDEX "facility_components_organization_id_branch_id_code_key" ON "facility_components"("organization_id", "branch_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "facility_components_organization_id_branch_id_id_key" ON "facility_components"("organization_id", "branch_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "facility_components_organization_id_id_key" ON "facility_components"("organization_id", "id");

-- CreateIndex
CREATE INDEX "facility_restrictions_organization_id_branch_id_facility_id_status_starts_at_idx" ON "facility_restrictions"("organization_id", "branch_id", "facility_id", "status", "starts_at");

-- CreateIndex
CREATE UNIQUE INDEX "facility_restrictions_organization_id_id_key" ON "facility_restrictions"("organization_id", "id");

-- CreateIndex
CREATE INDEX "facility_downtime_organization_id_branch_id_facility_id_start_at_idx" ON "facility_downtime"("organization_id", "branch_id", "facility_id", "start_at");

-- CreateIndex
CREATE INDEX "facility_downtime_organization_id_work_order_id_idx" ON "facility_downtime"("organization_id", "work_order_id");

-- CreateIndex
CREATE UNIQUE INDEX "facility_downtime_organization_id_id_key" ON "facility_downtime"("organization_id", "id");

-- CreateIndex
CREATE INDEX "maintenance_categories_organization_id_is_active_idx" ON "maintenance_categories"("organization_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_categories_organization_id_code_key" ON "maintenance_categories"("organization_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_categories_organization_id_id_key" ON "maintenance_categories"("organization_id", "id");

-- CreateIndex
CREATE INDEX "maintenance_priorities_organization_id_is_active_level_idx" ON "maintenance_priorities"("organization_id", "is_active", "level");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_priorities_organization_id_code_key" ON "maintenance_priorities"("organization_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_priorities_organization_id_id_key" ON "maintenance_priorities"("organization_id", "id");

-- CreateIndex
CREATE INDEX "maintenance_teams_organization_id_branch_id_is_active_idx" ON "maintenance_teams"("organization_id", "branch_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_teams_organization_id_branch_id_code_key" ON "maintenance_teams"("organization_id", "branch_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_teams_organization_id_branch_id_id_key" ON "maintenance_teams"("organization_id", "branch_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_teams_organization_id_id_key" ON "maintenance_teams"("organization_id", "id");

-- CreateIndex
CREATE INDEX "maintenance_team_members_organization_id_branch_id_employee_id_idx" ON "maintenance_team_members"("organization_id", "branch_id", "employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_team_members_organization_id_team_id_employee_id_key" ON "maintenance_team_members"("organization_id", "team_id", "employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_team_members_organization_id_id_key" ON "maintenance_team_members"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_settings_organization_id_branch_id_key" ON "maintenance_settings"("organization_id", "branch_id");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_settings_organization_id_id_key" ON "maintenance_settings"("organization_id", "id");

-- CreateIndex
CREATE INDEX "maintenance_requests_organization_id_branch_id_status_request_date_idx" ON "maintenance_requests"("organization_id", "branch_id", "status", "request_date");

-- CreateIndex
CREATE INDEX "maintenance_requests_organization_id_branch_id_facility_id_status_idx" ON "maintenance_requests"("organization_id", "branch_id", "facility_id", "status");

-- CreateIndex
CREATE INDEX "maintenance_requests_organization_id_requested_by_employee_id_status_idx" ON "maintenance_requests"("organization_id", "requested_by_employee_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_requests_organization_id_request_number_key" ON "maintenance_requests"("organization_id", "request_number");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_requests_organization_id_id_key" ON "maintenance_requests"("organization_id", "id");

-- CreateIndex
CREATE INDEX "maintenance_request_history_organization_id_request_id_created_at_idx" ON "maintenance_request_history"("organization_id", "request_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_request_history_organization_id_id_key" ON "maintenance_request_history"("organization_id", "id");

-- CreateIndex
CREATE INDEX "work_orders_organization_id_branch_id_status_target_completion_idx" ON "work_orders"("organization_id", "branch_id", "status", "target_completion");

-- CreateIndex
CREATE INDEX "work_orders_organization_id_branch_id_assigned_employee_id_status_idx" ON "work_orders"("organization_id", "branch_id", "assigned_employee_id", "status");

-- CreateIndex
CREATE INDEX "work_orders_organization_id_facility_id_status_idx" ON "work_orders"("organization_id", "facility_id", "status");

-- CreateIndex
CREATE INDEX "work_orders_organization_id_fixed_asset_id_status_idx" ON "work_orders"("organization_id", "fixed_asset_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "work_orders_organization_id_work_order_number_key" ON "work_orders"("organization_id", "work_order_number");

-- CreateIndex
CREATE UNIQUE INDEX "work_orders_organization_id_id_key" ON "work_orders"("organization_id", "id");

-- CreateIndex
CREATE INDEX "work_order_history_organization_id_work_order_id_created_at_idx" ON "work_order_history"("organization_id", "work_order_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "work_order_history_organization_id_id_key" ON "work_order_history"("organization_id", "id");

-- CreateIndex
CREATE INDEX "work_order_materials_organization_id_branch_id_status_idx" ON "work_order_materials"("organization_id", "branch_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "work_order_materials_organization_id_id_key" ON "work_order_materials"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "work_order_materials_organization_id_work_order_id_item_id_key" ON "work_order_materials"("organization_id", "work_order_id", "item_id");

-- CreateIndex
CREATE UNIQUE INDEX "work_order_materials_organization_id_stock_issue_id_item_id_key" ON "work_order_materials"("organization_id", "stock_issue_id", "item_id");

-- CreateIndex
CREATE INDEX "preventive_plans_organization_id_branch_id_is_active_next_due_date_idx" ON "preventive_plans"("organization_id", "branch_id", "is_active", "next_due_date");

-- CreateIndex
CREATE UNIQUE INDEX "preventive_plans_organization_id_plan_number_key" ON "preventive_plans"("organization_id", "plan_number");

-- CreateIndex
CREATE UNIQUE INDEX "preventive_plans_organization_id_id_key" ON "preventive_plans"("organization_id", "id");

-- CreateIndex
CREATE INDEX "preventive_occurrences_organization_id_branch_id_status_due_date_idx" ON "preventive_occurrences"("organization_id", "branch_id", "status", "due_date");

-- CreateIndex
CREATE UNIQUE INDEX "preventive_occurrences_organization_id_id_key" ON "preventive_occurrences"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "preventive_occurrences_organization_id_plan_id_due_date_key" ON "preventive_occurrences"("organization_id", "plan_id", "due_date");

-- CreateIndex
CREATE INDEX "maintenance_checklist_templates_organization_id_branch_id_is_active_idx" ON "maintenance_checklist_templates"("organization_id", "branch_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_checklist_templates_organization_id_branch_id_code_key" ON "maintenance_checklist_templates"("organization_id", "branch_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_checklist_templates_organization_id_id_key" ON "maintenance_checklist_templates"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_checklist_items_organization_id_id_key" ON "maintenance_checklist_items"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_checklist_items_organization_id_template_id_sequence_key" ON "maintenance_checklist_items"("organization_id", "template_id", "sequence");

-- CreateIndex
CREATE INDEX "maintenance_inspections_organization_id_branch_id_status_inspection_date_idx" ON "maintenance_inspections"("organization_id", "branch_id", "status", "inspection_date");

-- CreateIndex
CREATE INDEX "maintenance_inspections_organization_id_work_order_id_idx" ON "maintenance_inspections"("organization_id", "work_order_id");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_inspections_organization_id_inspection_number_key" ON "maintenance_inspections"("organization_id", "inspection_number");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_inspections_organization_id_id_key" ON "maintenance_inspections"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_inspection_items_organization_id_inspection_id_sequence_key" ON "maintenance_inspection_items"("organization_id", "inspection_id", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_inspection_items_organization_id_id_key" ON "maintenance_inspection_items"("organization_id", "id");

-- CreateIndex
CREATE INDEX "maintenance_contracts_organization_id_branch_id_renewal_status_end_date_idx" ON "maintenance_contracts"("organization_id", "branch_id", "renewal_status", "end_date");

-- CreateIndex
CREATE INDEX "maintenance_contracts_organization_id_supplier_id_idx" ON "maintenance_contracts"("organization_id", "supplier_id");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_contracts_organization_id_contract_number_key" ON "maintenance_contracts"("organization_id", "contract_number");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_contracts_organization_id_id_key" ON "maintenance_contracts"("organization_id", "id");

-- CreateIndex
CREATE INDEX "maintenance_contract_coverages_organization_id_contract_id_idx" ON "maintenance_contract_coverages"("organization_id", "contract_id");

-- CreateIndex
CREATE INDEX "maintenance_contract_coverages_organization_id_branch_id_fixed_asset_id_idx" ON "maintenance_contract_coverages"("organization_id", "branch_id", "fixed_asset_id");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_contract_coverages_organization_id_id_key" ON "maintenance_contract_coverages"("organization_id", "id");

-- CreateIndex
CREATE INDEX "contractor_services_organization_id_branch_id_work_order_id_idx" ON "contractor_services"("organization_id", "branch_id", "work_order_id");

-- CreateIndex
CREATE INDEX "contractor_services_organization_id_supplier_id_service_date_idx" ON "contractor_services"("organization_id", "supplier_id", "service_date");

-- CreateIndex
CREATE UNIQUE INDEX "contractor_services_organization_id_id_key" ON "contractor_services"("organization_id", "id");

-- CreateIndex
CREATE INDEX "maintenance_costs_organization_id_branch_id_status_incurred_date_idx" ON "maintenance_costs"("organization_id", "branch_id", "status", "incurred_date");

-- CreateIndex
CREATE INDEX "maintenance_costs_organization_id_work_order_id_idx" ON "maintenance_costs"("organization_id", "work_order_id");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_costs_organization_id_id_key" ON "maintenance_costs"("organization_id", "id");

-- CreateIndex
CREATE INDEX "maintenance_documents_organization_id_branch_id_entity_type_entity_id_idx" ON "maintenance_documents"("organization_id", "branch_id", "entity_type", "entity_id");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_documents_organization_id_id_key" ON "maintenance_documents"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_documents_organization_id_entity_type_entity_id_attachment_id_key" ON "maintenance_documents"("organization_id", "entity_type", "entity_id", "attachment_id");

-- CreateIndex
CREATE INDEX "maintenance_events_organization_id_entity_type_entity_id_created_at_idx" ON "maintenance_events"("organization_id", "entity_type", "entity_id", "created_at");

-- CreateIndex
CREATE INDEX "maintenance_events_organization_id_branch_id_created_at_idx" ON "maintenance_events"("organization_id", "branch_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_events_organization_id_id_key" ON "maintenance_events"("organization_id", "id");


-- ---------------------------------------------------------------------------
-- Task 020 validation triggers.
-- ---------------------------------------------------------------------------
CREATE TRIGGER "facilities_validate"
BEFORE INSERT ON "facilities"
WHEN (NEW."capacity" IS NOT NULL AND NEW."capacity" < 0)
  OR NEW."status" NOT IN ('AVAILABLE','PARTIALLY_AVAILABLE','TEMPORARILY_UNAVAILABLE','UNDER_MAINTENANCE','RESTRICTED','PERMANENTLY_CLOSED')
BEGIN SELECT RAISE(ABORT, 'invalid facility'); END;

CREATE TRIGGER "facilities_validate_update"
BEFORE UPDATE ON "facilities"
WHEN (NEW."capacity" IS NOT NULL AND NEW."capacity" < 0)
  OR NEW."status" NOT IN ('AVAILABLE','PARTIALLY_AVAILABLE','TEMPORARILY_UNAVAILABLE','UNDER_MAINTENANCE','RESTRICTED','PERMANENTLY_CLOSED')
BEGIN SELECT RAISE(ABORT, 'invalid facility'); END;

CREATE TRIGGER "facility_restrictions_validate"
BEFORE INSERT ON "facility_restrictions"
WHEN NEW."restriction_type" NOT IN ('UNSAFE','UNAVAILABLE','RESTRICTED')
  OR NEW."status" NOT IN ('ACTIVE','CLEARED')
  OR (NEW."status" = 'CLEARED' AND (NEW."cleared_by" IS NULL OR NEW."cleared_at" IS NULL))
BEGIN SELECT RAISE(ABORT, 'invalid facility restriction'); END;

CREATE TRIGGER "maintenance_requests_validate"
BEFORE INSERT ON "maintenance_requests"
WHEN NEW."status" NOT IN ('DRAFT','SUBMITTED','UNDER_REVIEW','APPROVED','REJECTED','ASSIGNED','IN_PROGRESS','ON_HOLD','COMPLETED','VERIFIED','CLOSED','CANCELLED')
BEGIN SELECT RAISE(ABORT, 'invalid maintenance request'); END;

CREATE TRIGGER "work_orders_validate"
BEFORE INSERT ON "work_orders"
WHEN NEW."status" NOT IN ('DRAFT','APPROVED','ASSIGNED','SCHEDULED','IN_PROGRESS','WAITING_FOR_PARTS','WAITING_FOR_SUPPLIER','ON_HOLD','COMPLETED','AWAITING_VERIFICATION','VERIFIED','CLOSED','CANCELLED')
  OR NEW."estimated_cost_minor" < 0
  OR NEW."actual_cost_minor" < 0
BEGIN SELECT RAISE(ABORT, 'invalid work order'); END;

CREATE TRIGGER "work_orders_validate_update"
BEFORE UPDATE ON "work_orders"
WHEN NEW."status" NOT IN ('DRAFT','APPROVED','ASSIGNED','SCHEDULED','IN_PROGRESS','WAITING_FOR_PARTS','WAITING_FOR_SUPPLIER','ON_HOLD','COMPLETED','AWAITING_VERIFICATION','VERIFIED','CLOSED','CANCELLED')
  OR NEW."estimated_cost_minor" < 0
  OR NEW."actual_cost_minor" < 0
BEGIN SELECT RAISE(ABORT, 'invalid work order'); END;

CREATE TRIGGER "work_order_materials_validate"
BEFORE INSERT ON "work_order_materials"
WHEN NEW."requested_quantity" <= 0
  OR NEW."issued_quantity" < 0
  OR NEW."returned_quantity" < 0
  OR NEW."unit_cost_minor" < 0
  OR NEW."status" NOT IN ('REQUESTED','ISSUED','PARTIALLY_ISSUED','RETURNED','CANCELLED')
BEGIN SELECT RAISE(ABORT, 'invalid work order material'); END;

CREATE TRIGGER "preventive_plans_validate"
BEFORE INSERT ON "preventive_plans"
WHEN NEW."frequency" NOT IN ('DAILY','WEEKLY','MONTHLY','QUARTERLY','SEMIANNUAL','ANNUAL','CUSTOM')
  OR (NEW."frequency" = 'CUSTOM' AND (NEW."interval_days" IS NULL OR NEW."interval_days" <= 0))
BEGIN SELECT RAISE(ABORT, 'invalid preventive plan'); END;

CREATE TRIGGER "maintenance_inspection_items_validate"
BEFORE INSERT ON "maintenance_inspection_items"
WHEN NEW."result" NOT IN ('PASS','FAIL','NOT_APPLICABLE')
BEGIN SELECT RAISE(ABORT, 'invalid inspection item'); END;

CREATE TRIGGER "maintenance_costs_validate"
BEFORE INSERT ON "maintenance_costs"
WHEN NEW."amount_minor" < 0
  OR NEW."cost_type" NOT IN ('LABOR','PARTS','CONTRACTOR','OTHER')
  OR NEW."status" NOT IN ('ESTIMATED','APPROVED','INCURRED','INVOICED','PAID')
BEGIN SELECT RAISE(ABORT, 'invalid maintenance cost'); END;

CREATE TRIGGER "maintenance_contracts_validate"
BEFORE INSERT ON "maintenance_contracts"
WHEN NEW."end_date" < NEW."start_date"
  OR NEW."renewal_status" NOT IN ('ACTIVE','EXPIRING','EXPIRED','RENEWED','TERMINATED','CANCELLED')
BEGIN SELECT RAISE(ABORT, 'invalid maintenance contract'); END;

-- ---------------------------------------------------------------------------
-- Task 020 permissions. Administrators receive all codes; staff receive the
-- requester-facing subset. Existing custom roles can be granted more later.
-- ---------------------------------------------------------------------------
INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description") VALUES
('perm-facilities-dashboard-view','facilities.dashboard.view','facilities.dashboard','view','branch','View facilities dashboard','عرض لوحة المرافق','View facility status, availability, and maintenance summaries.'),
('perm-facilities-view','facilities.view','facilities','view','branch','View facilities','عرض المرافق','View the facility registry, components, and availability.'),
('perm-facilities-manage','facilities.manage','facilities','manage','branch','Manage facilities','إدارة المرافق','Create and update facilities, components, and facility types.'),
('perm-facilities-restriction-view','facilities.restriction.view','facilities.restriction','view','branch','View safety restrictions','عرض قيود السلامة','View facility restrictions and clearance history.'),
('perm-facilities-restriction-record','facilities.restriction.record','facilities.restriction','manage','branch','Record safety restrictions','تسجيل قيود السلامة','Flag a facility or component as unsafe or unavailable.'),
('perm-facilities-restriction-clear','facilities.restriction.clear','facilities.restriction','approve','branch','Clear safety restrictions','رفع قيود السلامة','Clear a safety restriction after authorized verification.'),
('perm-facilities-availability-manage','facilities.availability.manage','facilities.availability','manage','branch','Manage facility availability and downtime','إدارة إتاحة المرافق والتوقف','Record facility availability states and downtime.'),
('perm-maintenance-dashboard-view','maintenance.dashboard.view','maintenance.dashboard','view','branch','View maintenance dashboard','عرض لوحة الصيانة','View maintenance workloads, due plans, and status counters.'),
('perm-maintenance-settings-manage','maintenance.settings.manage','maintenance.settings','manage','branch','Manage maintenance settings','إدارة إعدادات الصيانة','Configure maintenance numbering, approvals, and safety policies.'),
('perm-maintenance-request-view','maintenance.request.view','maintenance.request','view','branch','View maintenance requests','عرض طلبات الصيانة','View maintenance requests and their history.'),
('perm-maintenance-request-create','maintenance.request.create','maintenance.request','create','branch','Create maintenance requests','إنشاء طلبات الصيانة','Submit maintenance requests for facilities and assets.'),
('perm-maintenance-request-review','maintenance.request.review','maintenance.request','manage','branch','Review maintenance requests','مراجعة طلبات الصيانة','Review requests and move them to approval.'),
('perm-maintenance-request-approve','maintenance.request.approve','maintenance.request','approve','branch','Approve maintenance requests','اعتماد طلبات الصيانة','Approve or reject maintenance requests.'),
('perm-maintenance-work-order-view','maintenance.work_order.view','maintenance.work_order','view','branch','View work orders','عرض أوامر العمل','View work orders, materials, costs, and history.'),
('perm-maintenance-work-order-manage','maintenance.work_order.manage','maintenance.work_order','manage','branch','Manage work orders','إدارة أوامر العمل','Create, schedule, update, and cancel work orders.'),
('perm-maintenance-work-order-assign','maintenance.work_order.assign','maintenance.work_order','manage','branch','Assign work orders','إسناد أوامر العمل','Assign technicians, teams, and external providers.'),
('perm-maintenance-work-order-complete','maintenance.work_order.complete','maintenance.work_order','manage','branch','Complete work orders','إكمال أوامر العمل','Record work completion and supporting evidence.'),
('perm-maintenance-work-order-verify','maintenance.work_order.verify','maintenance.work_order','approve','branch','Verify completed work','التحقق من إنجاز العمل','Verify completed work and safety-critical inspections.'),
('perm-maintenance-work-order-close','maintenance.work_order.close','maintenance.work_order','approve','branch','Close work orders','إغلاق أوامر العمل','Close verified work orders and preserve history.'),
('perm-maintenance-work-order-reopen','maintenance.work_order.reopen','maintenance.work_order','approve','branch','Reopen work orders','إعادة فتح أوامر العمل','Reopen closed work orders with a documented reason.'),
('perm-maintenance-preventive-manage','maintenance.preventive.manage','maintenance.preventive','manage','branch','Manage preventive maintenance','إدارة الصيانة الوقائية','Create plans, reschedule due dates, and generate work orders.'),
('perm-maintenance-inspection-view','maintenance.inspection.view','maintenance.inspection','view','branch','View inspections','عرض الفحوصات','View inspection templates, results, and history.'),
('perm-maintenance-inspection-perform','maintenance.inspection.perform','maintenance.inspection','manage','branch','Perform inspections','تنفيذ الفحوصات','Create inspections, record checklist results, and exceptions.'),
('perm-maintenance-materials-request','maintenance.materials.request','maintenance.materials','create','branch','Request maintenance materials','طلب مواد الصيانة','Request spare parts through the existing inventory issue workflow.'),
('perm-maintenance-contractor-manage','maintenance.contractor.manage','maintenance.contractor','manage','branch','Manage contractor services','إدارة خدمات المقاولين','Record external maintenance providers and service acceptance.'),
('perm-maintenance-contract-manage','maintenance.contract.manage','maintenance.contract','manage','branch','Manage maintenance contracts and warranties','إدارة عقود وضمانات الصيانة','Record warranties, service contracts, and expiry dates.'),
('perm-maintenance-cost-view','maintenance.cost.view','maintenance.cost','view','branch','View maintenance costs','عرض تكاليف الصيانة','View estimated, approved, and incurred maintenance costs.'),
('perm-maintenance-cost-manage','maintenance.cost.manage','maintenance.cost','manage','branch','Record maintenance costs','تسجيل تكاليف الصيانة','Record approved, incurred, invoiced, and paid maintenance cost components.'),
('perm-maintenance-team-manage','maintenance.team.manage','maintenance.team','manage','branch','Manage maintenance teams','إدارة فرق الصيانة','Create maintenance teams and assign employees.'),
('perm-maintenance-report-view','maintenance.report.view','maintenance.report','view','branch','View maintenance reports','عرض تقارير الصيانة','View maintenance, cost, downtime, and compliance reports.'),
('perm-maintenance-report-export','maintenance.report.export','maintenance.report','export','branch','Export maintenance reports','تصدير تقارير الصيانة','Export authorized maintenance reports.'),
('perm-maintenance-attachment-view','maintenance.attachment.view','maintenance.attachment','view','branch','View maintenance documents','عرض مستندات الصيانة','Download authorized maintenance documents and evidence.');

INSERT OR IGNORE INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
CROSS JOIN "permissions" p
WHERE r."code" IN ('ADMIN', 'administrator')
  AND (p."code" LIKE 'facilities.%' OR p."code" LIKE 'maintenance.%');

INSERT OR IGNORE INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
CROSS JOIN "permissions" p
WHERE r."code" = 'staff'
  AND p."code" IN (
    'facilities.view',
    'maintenance.request.view',
    'maintenance.request.create',
    'maintenance.inspection.view',
    'maintenance.attachment.view'
  );
