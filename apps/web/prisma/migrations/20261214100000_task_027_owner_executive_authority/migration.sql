-- CreateTable
CREATE TABLE "owner_settings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "segregation_of_duties" BOOLEAN NOT NULL DEFAULT true,
    "allow_self_approval" BOOLEAN NOT NULL DEFAULT false,
    "require_decision_ack" BOOLEAN NOT NULL DEFAULT true,
    "require_execution_proof" BOOLEAN NOT NULL DEFAULT true,
    "updated_by" TEXT NOT NULL,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "owner_settings_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "owner_settings_organization_id_updated_by_fkey" FOREIGN KEY ("organization_id", "updated_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "owner_authority_grants" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "granted_by" TEXT NOT NULL,
    "granted_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_by" TEXT,
    "revoked_at" DATETIME,
    "revocation_reason" TEXT,
    "notes" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "owner_authority_grants_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "owner_authority_grants_organization_id_user_id_fkey" FOREIGN KEY ("organization_id", "user_id") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "owner_authority_grants_organization_id_granted_by_fkey" FOREIGN KEY ("organization_id", "granted_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "owner_authority_grants_organization_id_revoked_by_fkey" FOREIGN KEY ("organization_id", "revoked_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "owner_approval_categories" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "module" TEXT NOT NULL,
    "requires_budget" BOOLEAN NOT NULL DEFAULT false,
    "requires_owner" BOOLEAN NOT NULL DEFAULT true,
    "required_levels" INTEGER NOT NULL DEFAULT 1,
    "requires_confidential" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "owner_approval_categories_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "owner_approval_categories_organization_id_created_by_fkey" FOREIGN KEY ("organization_id", "created_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "owner_approval_categories_organization_id_updated_by_fkey" FOREIGN KEY ("organization_id", "updated_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "owner_approval_limits" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT,
    "category_id" TEXT,
    "request_type" TEXT,
    "currency_code" TEXT NOT NULL,
    "max_amount_minor" INTEGER,
    "period_start" DATETIME,
    "period_end" DATETIME,
    "approver_role" TEXT NOT NULL DEFAULT 'DELEGATE',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "owner_approval_limits_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "owner_approval_limits_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "owner_approval_limits_organization_id_category_id_fkey" FOREIGN KEY ("organization_id", "category_id") REFERENCES "owner_approval_categories" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "owner_approval_limits_currency_code_fkey" FOREIGN KEY ("currency_code") REFERENCES "currencies" ("code") ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT "owner_approval_limits_organization_id_created_by_fkey" FOREIGN KEY ("organization_id", "created_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "owner_approval_requests" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "category_id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "request_type" TEXT NOT NULL,
    "source_module" TEXT,
    "source_entity_type" TEXT,
    "source_entity_id" TEXT,
    "source_key" TEXT,
    "requested_by" TEXT NOT NULL,
    "department_id" TEXT,
    "subject_employee_id" TEXT,
    "description_en" TEXT NOT NULL,
    "description_ar" TEXT,
    "justification" TEXT NOT NULL,
    "amount_minor" INTEGER,
    "currency_code" TEXT,
    "exchange_rate_snapshot_id" TEXT,
    "exchange_rate" TEXT,
    "base_amount_minor" INTEGER,
    "budget_id" TEXT,
    "budget_line_id" TEXT,
    "budget_available_minor" INTEGER,
    "budget_overrun" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "required_levels" INTEGER NOT NULL DEFAULT 1,
    "current_level" INTEGER NOT NULL DEFAULT 0,
    "submitted_at" DATETIME,
    "decision_by" TEXT,
    "decision_at" DATETIME,
    "decision_reason" TEXT,
    "return_reason" TEXT,
    "info_requested" TEXT,
    "due_date" DATETIME,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "owner_approval_requests_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "owner_approval_requests_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "owner_approval_requests_organization_id_category_id_fkey" FOREIGN KEY ("organization_id", "category_id") REFERENCES "owner_approval_categories" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "owner_approval_requests_organization_id_requested_by_fkey" FOREIGN KEY ("organization_id", "requested_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "owner_approval_requests_organization_id_decision_by_fkey" FOREIGN KEY ("organization_id", "decision_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "owner_approval_requests_organization_id_created_by_fkey" FOREIGN KEY ("organization_id", "created_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "owner_approval_requests_organization_id_updated_by_fkey" FOREIGN KEY ("organization_id", "updated_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "owner_approval_requests_organization_id_department_id_fkey" FOREIGN KEY ("organization_id", "department_id") REFERENCES "hr_departments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "owner_approval_requests_organization_id_subject_employee_id_fkey" FOREIGN KEY ("organization_id", "subject_employee_id") REFERENCES "hr_employees" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "owner_approval_requests_organization_id_budget_id_fkey" FOREIGN KEY ("organization_id", "budget_id") REFERENCES "finance_budgets" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "owner_approval_requests_organization_id_budget_line_id_fkey" FOREIGN KEY ("organization_id", "budget_line_id") REFERENCES "finance_budget_lines" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "owner_approval_requests_currency_code_fkey" FOREIGN KEY ("currency_code") REFERENCES "currencies" ("code") ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT "owner_approval_requests_exchange_rate_snapshot_id_fkey" FOREIGN KEY ("exchange_rate_snapshot_id") REFERENCES "exchange_rate_snapshots" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "owner_approval_actions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "request_id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "actor_id" TEXT NOT NULL,
    "delegation_id" TEXT,
    "reason" TEXT,
    "from_status" TEXT,
    "to_status" TEXT,
    "metadata_json" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "owner_approval_actions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "owner_approval_actions_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "owner_approval_actions_organization_id_request_id_fkey" FOREIGN KEY ("organization_id", "request_id") REFERENCES "owner_approval_requests" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "owner_approval_actions_organization_id_actor_id_fkey" FOREIGN KEY ("organization_id", "actor_id") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "owner_approval_actions_organization_id_delegation_id_fkey" FOREIGN KEY ("organization_id", "delegation_id") REFERENCES "owner_delegations" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "owner_approval_executions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "request_id" TEXT NOT NULL,
    "executed_amount_minor" INTEGER NOT NULL,
    "currency_code" TEXT NOT NULL,
    "executed_at" DATETIME NOT NULL,
    "executed_by" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "notes" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "owner_approval_executions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "owner_approval_executions_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "owner_approval_executions_organization_id_request_id_fkey" FOREIGN KEY ("organization_id", "request_id") REFERENCES "owner_approval_requests" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "owner_approval_executions_currency_code_fkey" FOREIGN KEY ("currency_code") REFERENCES "currencies" ("code") ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT "owner_approval_executions_organization_id_executed_by_fkey" FOREIGN KEY ("organization_id", "executed_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "owner_delegations" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT,
    "all_branches" BOOLEAN NOT NULL DEFAULT false,
    "category_id" TEXT,
    "request_type" TEXT,
    "delegator_user_id" TEXT NOT NULL,
    "delegate_user_id" TEXT NOT NULL,
    "max_amount_minor" INTEGER,
    "currency_code" TEXT,
    "starts_at" DATETIME NOT NULL,
    "ends_at" DATETIME NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "revoked_at" DATETIME,
    "revoked_by" TEXT,
    "revocation_reason" TEXT,
    "notes" TEXT,
    "created_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "owner_delegations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "owner_delegations_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "owner_delegations_organization_id_category_id_fkey" FOREIGN KEY ("organization_id", "category_id") REFERENCES "owner_approval_categories" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "owner_delegations_organization_id_delegator_user_id_fkey" FOREIGN KEY ("organization_id", "delegator_user_id") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "owner_delegations_organization_id_delegate_user_id_fkey" FOREIGN KEY ("organization_id", "delegate_user_id") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "owner_delegations_organization_id_revoked_by_fkey" FOREIGN KEY ("organization_id", "revoked_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "owner_delegations_organization_id_created_by_fkey" FOREIGN KEY ("organization_id", "created_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "owner_delegations_currency_code_fkey" FOREIGN KEY ("currency_code") REFERENCES "currencies" ("code") ON DELETE RESTRICT ON UPDATE RESTRICT
);

-- CreateTable
CREATE TABLE "owner_decisions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT,
    "all_branches" BOOLEAN NOT NULL DEFAULT false,
    "decision_number" TEXT NOT NULL,
    "title_en" TEXT NOT NULL,
    "title_ar" TEXT NOT NULL,
    "body_en" TEXT NOT NULL,
    "body_ar" TEXT NOT NULL,
    "issued_at" DATETIME,
    "effective_date" DATETIME,
    "priority" TEXT NOT NULL DEFAULT 'NORMAL',
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "assigned_to_user_id" TEXT,
    "due_date" DATETIME,
    "completed_at" DATETIME,
    "completion_evidence" TEXT,
    "scope_json" TEXT NOT NULL DEFAULT '{}',
    "created_by" TEXT NOT NULL,
    "issued_by" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "owner_decisions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "owner_decisions_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "owner_decisions_organization_id_assigned_to_user_id_fkey" FOREIGN KEY ("organization_id", "assigned_to_user_id") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "owner_decisions_organization_id_created_by_fkey" FOREIGN KEY ("organization_id", "created_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "owner_decisions_organization_id_issued_by_fkey" FOREIGN KEY ("organization_id", "issued_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "owner_decision_events" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "decision_id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "actor_id" TEXT NOT NULL,
    "reason" TEXT,
    "from_status" TEXT,
    "to_status" TEXT,
    "metadata_json" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "owner_decision_events_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "owner_decision_events_organization_id_decision_id_fkey" FOREIGN KEY ("organization_id", "decision_id") REFERENCES "owner_decisions" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "owner_decision_events_organization_id_actor_id_fkey" FOREIGN KEY ("organization_id", "actor_id") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "owner_decision_acknowledgements" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "decision_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "acknowledged_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,
    CONSTRAINT "owner_decision_acknowledgements_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "owner_decision_acknowledgements_organization_id_decision_id_fkey" FOREIGN KEY ("organization_id", "decision_id") REFERENCES "owner_decisions" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "owner_decision_acknowledgements_organization_id_user_id_fkey" FOREIGN KEY ("organization_id", "user_id") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "finance_budgets" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "academic_year_id" TEXT,
    "parent_budget_id" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "fiscal_year" INTEGER NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "currency_code" TEXT NOT NULL,
    "total_amount_minor" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "notes" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "approved_by" TEXT,
    "approved_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "finance_budgets_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "finance_budgets_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "finance_budgets_organization_id_academic_year_id_fkey" FOREIGN KEY ("organization_id", "academic_year_id") REFERENCES "academic_years" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "finance_budgets_currency_code_fkey" FOREIGN KEY ("currency_code") REFERENCES "currencies" ("code") ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT "finance_budgets_organization_id_parent_budget_id_fkey" FOREIGN KEY ("organization_id", "parent_budget_id") REFERENCES "finance_budgets" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "finance_budgets_organization_id_created_by_fkey" FOREIGN KEY ("organization_id", "created_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "finance_budgets_organization_id_approved_by_fkey" FOREIGN KEY ("organization_id", "approved_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "finance_budget_lines" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "budget_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "amount_minor" INTEGER NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "finance_budget_lines_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "finance_budget_lines_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "finance_budget_lines_organization_id_budget_id_fkey" FOREIGN KEY ("organization_id", "budget_id") REFERENCES "finance_budgets" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "finance_budget_transfers" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "budget_id" TEXT NOT NULL,
    "from_line_id" TEXT NOT NULL,
    "to_line_id" TEXT NOT NULL,
    "amount_minor" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "reason" TEXT NOT NULL,
    "requested_by" TEXT NOT NULL,
    "approved_by" TEXT,
    "approved_at" DATETIME,
    "rejection_reason" TEXT,
    "created_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "finance_budget_transfers_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "finance_budget_transfers_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "finance_budget_transfers_organization_id_budget_id_fkey" FOREIGN KEY ("organization_id", "budget_id") REFERENCES "finance_budgets" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "finance_budget_transfers_organization_id_from_line_id_fkey" FOREIGN KEY ("organization_id", "from_line_id") REFERENCES "finance_budget_lines" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "finance_budget_transfers_organization_id_to_line_id_fkey" FOREIGN KEY ("organization_id", "to_line_id") REFERENCES "finance_budget_lines" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "finance_budget_transfers_organization_id_requested_by_fkey" FOREIGN KEY ("organization_id", "requested_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "finance_budget_transfers_organization_id_approved_by_fkey" FOREIGN KEY ("organization_id", "approved_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "finance_budget_transfers_organization_id_created_by_fkey" FOREIGN KEY ("organization_id", "created_by") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "finance_budget_events" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "budget_id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "actor_id" TEXT NOT NULL,
    "from_status" TEXT,
    "to_status" TEXT,
    "amount_minor" INTEGER,
    "reason" TEXT,
    "metadata_json" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "finance_budget_events_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "finance_budget_events_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "finance_budget_events_organization_id_budget_id_fkey" FOREIGN KEY ("organization_id", "budget_id") REFERENCES "finance_budgets" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "finance_budget_events_organization_id_actor_id_fkey" FOREIGN KEY ("organization_id", "actor_id") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "owner_settings_organization_id_key" ON "owner_settings"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "owner_settings_organization_id_id_key" ON "owner_settings"("organization_id", "id");

-- CreateIndex
CREATE INDEX "owner_authority_grants_organization_id_is_active_idx" ON "owner_authority_grants"("organization_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "owner_authority_grants_organization_id_user_id_key" ON "owner_authority_grants"("organization_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "owner_authority_grants_organization_id_id_key" ON "owner_authority_grants"("organization_id", "id");

-- CreateIndex
CREATE INDEX "owner_approval_categories_organization_id_module_is_active_sort_order_idx" ON "owner_approval_categories"("organization_id", "module", "is_active", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "owner_approval_categories_organization_id_code_key" ON "owner_approval_categories"("organization_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "owner_approval_categories_organization_id_id_key" ON "owner_approval_categories"("organization_id", "id");

-- CreateIndex
CREATE INDEX "owner_approval_limits_organization_id_branch_id_category_id_is_active_idx" ON "owner_approval_limits"("organization_id", "branch_id", "category_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "owner_approval_limits_organization_id_id_key" ON "owner_approval_limits"("organization_id", "id");

-- CreateIndex
CREATE INDEX "owner_approval_requests_organization_id_branch_id_status_submitted_at_idx" ON "owner_approval_requests"("organization_id", "branch_id", "status", "submitted_at");

-- CreateIndex
CREATE INDEX "owner_approval_requests_organization_id_category_id_status_idx" ON "owner_approval_requests"("organization_id", "category_id", "status");

-- CreateIndex
CREATE INDEX "owner_approval_requests_organization_id_requested_by_status_idx" ON "owner_approval_requests"("organization_id", "requested_by", "status");

-- CreateIndex
CREATE INDEX "owner_approval_requests_organization_id_budget_line_id_status_idx" ON "owner_approval_requests"("organization_id", "budget_line_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "owner_approval_requests_organization_id_reference_key" ON "owner_approval_requests"("organization_id", "reference");

-- CreateIndex
CREATE UNIQUE INDEX "owner_approval_requests_organization_id_source_key_key" ON "owner_approval_requests"("organization_id", "source_key");

-- CreateIndex
CREATE UNIQUE INDEX "owner_approval_requests_organization_id_id_key" ON "owner_approval_requests"("organization_id", "id");

-- CreateIndex
CREATE INDEX "owner_approval_actions_organization_id_request_id_created_at_idx" ON "owner_approval_actions"("organization_id", "request_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "owner_approval_actions_organization_id_id_key" ON "owner_approval_actions"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "owner_approval_executions_request_id_key" ON "owner_approval_executions"("request_id");

-- CreateIndex
CREATE INDEX "owner_approval_executions_organization_id_branch_id_executed_at_idx" ON "owner_approval_executions"("organization_id", "branch_id", "executed_at");

-- CreateIndex
CREATE UNIQUE INDEX "owner_approval_executions_organization_id_id_key" ON "owner_approval_executions"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "owner_approval_executions_organization_id_request_id_key" ON "owner_approval_executions"("organization_id", "request_id");

-- CreateIndex
CREATE UNIQUE INDEX "owner_approval_executions_organization_id_reference_key" ON "owner_approval_executions"("organization_id", "reference");

-- CreateIndex
CREATE INDEX "owner_delegations_organization_id_delegate_user_id_is_active_starts_at_ends_at_idx" ON "owner_delegations"("organization_id", "delegate_user_id", "is_active", "starts_at", "ends_at");

-- CreateIndex
CREATE INDEX "owner_delegations_organization_id_delegator_user_id_is_active_idx" ON "owner_delegations"("organization_id", "delegator_user_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "owner_delegations_organization_id_id_key" ON "owner_delegations"("organization_id", "id");

-- CreateIndex
CREATE INDEX "owner_decisions_organization_id_status_due_date_idx" ON "owner_decisions"("organization_id", "status", "due_date");

-- CreateIndex
CREATE INDEX "owner_decisions_organization_id_assigned_to_user_id_status_idx" ON "owner_decisions"("organization_id", "assigned_to_user_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "owner_decisions_organization_id_decision_number_key" ON "owner_decisions"("organization_id", "decision_number");

-- CreateIndex
CREATE UNIQUE INDEX "owner_decisions_organization_id_id_key" ON "owner_decisions"("organization_id", "id");

-- CreateIndex
CREATE INDEX "owner_decision_events_organization_id_decision_id_created_at_idx" ON "owner_decision_events"("organization_id", "decision_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "owner_decision_events_organization_id_id_key" ON "owner_decision_events"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "owner_decision_acknowledgements_organization_id_decision_id_user_id_key" ON "owner_decision_acknowledgements"("organization_id", "decision_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "owner_decision_acknowledgements_organization_id_id_key" ON "owner_decision_acknowledgements"("organization_id", "id");

-- CreateIndex
CREATE INDEX "finance_budgets_organization_id_branch_id_status_fiscal_year_idx" ON "finance_budgets"("organization_id", "branch_id", "status", "fiscal_year");

-- CreateIndex
CREATE UNIQUE INDEX "finance_budgets_organization_id_branch_id_fiscal_year_version_key" ON "finance_budgets"("organization_id", "branch_id", "fiscal_year", "version");

-- CreateIndex
CREATE UNIQUE INDEX "finance_budgets_organization_id_id_key" ON "finance_budgets"("organization_id", "id");

-- CreateIndex
CREATE INDEX "finance_budget_lines_organization_id_budget_id_sort_order_idx" ON "finance_budget_lines"("organization_id", "budget_id", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "finance_budget_lines_budget_id_code_key" ON "finance_budget_lines"("budget_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "finance_budget_lines_organization_id_id_key" ON "finance_budget_lines"("organization_id", "id");

-- CreateIndex
CREATE INDEX "finance_budget_transfers_organization_id_budget_id_status_idx" ON "finance_budget_transfers"("organization_id", "budget_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "finance_budget_transfers_organization_id_id_key" ON "finance_budget_transfers"("organization_id", "id");

-- CreateIndex
CREATE INDEX "finance_budget_events_organization_id_budget_id_created_at_idx" ON "finance_budget_events"("organization_id", "budget_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "finance_budget_events_organization_id_id_key" ON "finance_budget_events"("organization_id", "id");


-- ---------------------------------------------------------------------------
-- Task 027 owner executive authority permissions.
-- Permission codes are capability grants. Owner authority additionally requires
-- an active row in owner_authority_grants, so ADMIN alone cannot approve.
-- ---------------------------------------------------------------------------
INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description") VALUES
('perm-owner-portal-view','owner.portal.view','owner.portal','view','organization','View owner portal','عرض بوابة المالك','Access the owner executive workspace.'),
('perm-owner-approval-view','owner.approval.view','owner.approval','view','organization','View owner approvals','عرض اعتمادات المالك','View approval requests and their history.'),
('perm-owner-approval-confidential-view','owner.approval.confidential.view','owner.approval','view','organization','View confidential owner approvals','عرض اعتمادات المالك السرية','View salary, bonus, and other confidential approval requests.'),
('perm-owner-approval-create','owner.approval.create','owner.approval','create','organization','Create approval requests','إنشاء طلبات الاعتماد','Submit approval requests into the owner approval center.'),
('perm-owner-approval-review','owner.approval.review','owner.approval','check','organization','Review approval requests','مراجعة طلبات الاعتماد','Perform department, finance, or HR review steps.'),
('perm-owner-approval-decide','owner.approval.decide','owner.approval','approve','organization','Decide owner approvals','اتخاذ قرارات الاعتماد','Approve, reject, return, or request information on approvals.'),
('perm-owner-approval-escalate','owner.approval.escalate','owner.approval','manage','organization','Escalate approvals','تصعيد الاعتمادات','Escalate delayed approval requests.'),
('perm-owner-approval-execute','owner.approval.execute','owner.approval','verify','organization','Record approval execution','تسجيل تنفيذ الاعتماد','Record that an approved commitment was executed by finance or operations.'),
('perm-owner-budget-view','owner.budget.view','owner.budget','view','organization','View budgets','عرض الميزانيات','View branch and consolidated budgets.'),
('perm-owner-budget-manage','owner.budget.manage','owner.budget','manage','organization','Manage budgets','إدارة الميزانيات','Create budgets, lines, revisions, and transfers.'),
('perm-owner-decision-view','owner.decision.view','owner.decision','view','organization','View owner decisions','عرض قرارات المالك','View the owner decisions register.'),
('perm-owner-decision-manage','owner.decision.manage','owner.decision','manage','organization','Manage owner decisions','إدارة قرارات المالك','Draft, issue, update, and cancel owner decisions.'),
('perm-owner-decision-acknowledge','owner.decision.acknowledge','owner.decision','update','organization','Acknowledge owner decisions','إقرار قرارات المالك','Acknowledge assigned owner decisions.'),
('perm-owner-delegation-view','owner.delegation.view','owner.delegation','view','organization','View delegations','عرض التفويضات','View delegation of authority records.'),
('perm-owner-delegation-manage','owner.delegation.manage','owner.delegation','manage','organization','Manage delegations','إدارة التفويضات','Create and revoke delegation of authority.'),
('perm-owner-report-view','owner.report.view','owner.report','view','organization','View owner reports','عرض تقارير المالك','View executive oversight and decision reports.'),
('perm-owner-report-export','owner.report.export','owner.report','export','organization','Export owner reports','تصدير تقارير المالك','Export owner reports.'),
('perm-owner-settings-manage','owner.settings.manage','owner.settings','manage','organization','Manage owner settings','إدارة إعدادات المالك','Configure segregation of duties, approval limits, and owner policy.'),
('perm-owner-authority-manage','owner.authority.manage','owner.authority','manage','organization','Manage owner authority','إدارة صلاحيات المالك','Grant and revoke explicit owner authority.'),
('perm-owner-oversight-view','owner.oversight.view','owner.oversight','view','organization','View owner oversight','عرض الرقابة التنفيذية','View executive oversight metrics and exceptions.');

INSERT OR IGNORE INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
CROSS JOIN "permissions" p
WHERE r."code" IN ('ADMIN', 'administrator')
  AND p."code" LIKE 'owner.%';

-- Seed default categories for organizations that already have a user.
INSERT OR IGNORE INTO "owner_approval_categories" ("id", "organization_id", "code", "name_en", "name_ar", "module", "requires_budget", "requires_owner", "required_levels", "requires_confidential", "is_active", "sort_order", "created_by", "created_at", "updated_at")
SELECT 'oac-' || o."id" || '-' || c."code", o."id", c."code", c."name_en", c."name_ar", c."module", c."requires_budget", 1, c."required_levels", c."requires_confidential", 1, c."sort_order", u."id", CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "organizations" o
JOIN (SELECT "organization_id", MIN("id") AS "user_id" FROM "users" GROUP BY "organization_id") first_user ON first_user."organization_id" = o."id"
JOIN "users" u ON u."id" = first_user."user_id"
CROSS JOIN (
  SELECT 'ANNUAL_BUDGET' AS "code", 'Annual budget' AS "name_en", 'الموازنة السنوية' AS "name_ar", 'FINANCE' AS "module", 1 AS "requires_budget", 2 AS "required_levels", 0 AS "requires_confidential", 10 AS "sort_order"
  UNION ALL SELECT 'BUDGET_REVISION','Budget revision','تعديل الموازنة','FINANCE',1,2,0,20
  UNION ALL SELECT 'BUDGET_TRANSFER','Budget transfer','نقل بين بنود الموازنة','FINANCE',1,2,0,30
  UNION ALL SELECT 'EXPENDITURE','Expenditure request','طلب مصروف','FINANCE',1,2,0,40
  UNION ALL SELECT 'MAJOR_PURCHASE','Major purchase','شراء كبير','PROCUREMENT',1,2,0,50
  UNION ALL SELECT 'SUPPLIER_CONTRACT','Supplier contract','عقد مورد','PROCUREMENT',0,2,0,60
  UNION ALL SELECT 'SENIOR_APPOINTMENT','Senior appointment','تعيين قيادي','HR',0,2,0,70
  UNION ALL SELECT 'STAFF_HIRING','Staff hiring','تعيين موظف','HR',0,2,0,80
  UNION ALL SELECT 'PROMOTION','Promotion','ترقية','HR',0,2,0,90
  UNION ALL SELECT 'SALARY_CHANGE','Salary change','تعديل الراتب','HR',0,2,1,100
  UNION ALL SELECT 'BONUS','Bonus or exceptional compensation','مكافأة أو تعويض استثنائي','HR',0,2,1,110
  UNION ALL SELECT 'ADMIN_DECISION','Major administrative decision','قرار إداري كبير','ADMINISTRATION',0,1,0,120
  UNION ALL SELECT 'DEVELOPMENT_PLAN','School development plan','خطة تطوير المدرسة','ADMINISTRATION',0,1,0,130
  UNION ALL SELECT 'CAPITAL_EXPENDITURE','Capital expenditure','مصروف رأسمالي','FINANCE',1,2,0,140
  UNION ALL SELECT 'OTHER','Other approval','اعتماد آخر','ADMINISTRATION',0,1,0,999
) c;

-- ---------------------------------------------------------------------------
-- Integrity triggers. Event and execution rows are append-only.
-- ---------------------------------------------------------------------------
CREATE TRIGGER "owner_approval_actions_no_update" BEFORE UPDATE ON "owner_approval_actions"
BEGIN SELECT RAISE(ABORT, 'owner approval actions are append-only'); END;
CREATE TRIGGER "owner_approval_actions_no_delete" BEFORE DELETE ON "owner_approval_actions"
BEGIN SELECT RAISE(ABORT, 'owner approval actions are append-only'); END;
CREATE TRIGGER "owner_decision_events_no_update" BEFORE UPDATE ON "owner_decision_events"
BEGIN SELECT RAISE(ABORT, 'owner decision events are append-only'); END;
CREATE TRIGGER "owner_decision_events_no_delete" BEFORE DELETE ON "owner_decision_events"
BEGIN SELECT RAISE(ABORT, 'owner decision events are append-only'); END;
CREATE TRIGGER "finance_budget_events_no_update" BEFORE UPDATE ON "finance_budget_events"
BEGIN SELECT RAISE(ABORT, 'budget events are append-only'); END;
CREATE TRIGGER "finance_budget_events_no_delete" BEFORE DELETE ON "finance_budget_events"
BEGIN SELECT RAISE(ABORT, 'budget events are append-only'); END;
CREATE TRIGGER "owner_approval_executions_no_update" BEFORE UPDATE ON "owner_approval_executions"
BEGIN SELECT RAISE(ABORT, 'approval executions are append-only'); END;
CREATE TRIGGER "owner_approval_executions_no_delete" BEFORE DELETE ON "owner_approval_executions"
BEGIN SELECT RAISE(ABORT, 'approval executions are append-only'); END;
CREATE TRIGGER "owner_approval_requests_amount_check" BEFORE INSERT ON "owner_approval_requests"
WHEN NEW."amount_minor" IS NOT NULL AND NEW."amount_minor" < 0
BEGIN SELECT RAISE(ABORT, 'invalid owner approval amount'); END;
CREATE TRIGGER "owner_approval_requests_amount_check_update" BEFORE UPDATE ON "owner_approval_requests"
WHEN NEW."amount_minor" IS NOT NULL AND NEW."amount_minor" < 0
BEGIN SELECT RAISE(ABORT, 'invalid owner approval amount'); END;
CREATE TRIGGER "finance_budget_lines_amount_check" BEFORE INSERT ON "finance_budget_lines"
WHEN NEW."amount_minor" < 0
BEGIN SELECT RAISE(ABORT, 'invalid budget line amount'); END;
CREATE TRIGGER "finance_budget_lines_amount_check_update" BEFORE UPDATE ON "finance_budget_lines"
WHEN NEW."amount_minor" < 0
BEGIN SELECT RAISE(ABORT, 'invalid budget line amount'); END;
CREATE TRIGGER "finance_budget_transfers_amount_check" BEFORE INSERT ON "finance_budget_transfers"
WHEN NEW."amount_minor" <= 0
BEGIN SELECT RAISE(ABORT, 'invalid budget transfer amount'); END;
CREATE TRIGGER "owner_approval_executions_amount_check" BEFORE INSERT ON "owner_approval_executions"
WHEN NEW."executed_amount_minor" < 0
  OR NEW."executed_amount_minor" > (SELECT COALESCE("amount_minor", 0) FROM "owner_approval_requests" WHERE "id" = NEW."request_id")
BEGIN SELECT RAISE(ABORT, 'invalid approval execution amount'); END;
CREATE TRIGGER "owner_delegation_dates_check" BEFORE INSERT ON "owner_delegations"
WHEN NEW."ends_at" <= NEW."starts_at"
BEGIN SELECT RAISE(ABORT, 'invalid delegation dates'); END;
