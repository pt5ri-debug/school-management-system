-- CreateTable
CREATE TABLE "payroll_settings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "default_currency_code" TEXT NOT NULL,
    "payroll_frequency" TEXT NOT NULL DEFAULT 'MONTHLY',
    "payroll_prefix" TEXT NOT NULL DEFAULT 'PAY',
    "payslip_prefix" TEXT NOT NULL DEFAULT 'PSL',
    "payment_prefix" TEXT NOT NULL DEFAULT 'PMT',
    "working_days_per_month" INTEGER NOT NULL DEFAULT 22,
    "working_hours_per_day" INTEGER NOT NULL DEFAULT 8,
    "rounding_mode" TEXT NOT NULL DEFAULT 'half_up',
    "cutoff_day" INTEGER NOT NULL DEFAULT 25,
    "require_separate_approver" BOOLEAN NOT NULL DEFAULT true,
    "allow_reopen" BOOLEAN NOT NULL DEFAULT false,
    "deduct_unpaid_leave" BOOLEAN NOT NULL DEFAULT true,
    "unpaid_leave_deduction_basis_points" INTEGER NOT NULL DEFAULT 10000,
    "deduct_absence" BOOLEAN NOT NULL DEFAULT true,
    "absence_deduction_basis_points" INTEGER NOT NULL DEFAULT 10000,
    "deduct_late_minutes" BOOLEAN NOT NULL DEFAULT false,
    "late_deduction_per_minute_minor" INTEGER NOT NULL DEFAULT 0,
    "deduct_early_departure" BOOLEAN NOT NULL DEFAULT false,
    "early_deduction_per_minute_minor" INTEGER NOT NULL DEFAULT 0,
    "overtime_enabled" BOOLEAN NOT NULL DEFAULT true,
    "overtime_rate_basis_points" INTEGER NOT NULL DEFAULT 12500,
    "notes" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "payroll_settings_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "payroll_settings_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "payroll_components" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "component_type" TEXT NOT NULL,
    "calculation_method" TEXT NOT NULL,
    "is_taxable" BOOLEAN NOT NULL DEFAULT false,
    "statutory_classification" TEXT,
    "requires_approval" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "payroll_components_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "salary_structures" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "currency_code" TEXT NOT NULL,
    "effective_from" DATETIME NOT NULL,
    "effective_to" DATETIME,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "notes" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "salary_structures_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "salary_structure_components" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "structure_id" TEXT NOT NULL,
    "component_id" TEXT NOT NULL,
    "calculation_method" TEXT NOT NULL,
    "amount_minor" INTEGER,
    "rate_basis_points" INTEGER,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "salary_structure_components_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "salary_structure_components_organization_id_structure_id_fkey" FOREIGN KEY ("organization_id", "structure_id") REFERENCES "salary_structures" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "salary_structure_components_organization_id_component_id_fkey" FOREIGN KEY ("organization_id", "component_id") REFERENCES "payroll_components" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "employee_salaries" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "structure_id" TEXT,
    "currency_code" TEXT NOT NULL,
    "basic_salary_minor" INTEGER NOT NULL,
    "effective_from" DATETIME NOT NULL,
    "effective_to" DATETIME,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "reason" TEXT NOT NULL,
    "approved_by" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "employee_salaries_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "employee_salaries_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "employee_salaries_organization_id_employee_id_fkey" FOREIGN KEY ("organization_id", "employee_id") REFERENCES "hr_employees" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "employee_salaries_organization_id_structure_id_fkey" FOREIGN KEY ("organization_id", "structure_id") REFERENCES "salary_structures" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "employee_salary_components" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "salary_id" TEXT NOT NULL,
    "component_id" TEXT,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "component_type" TEXT NOT NULL,
    "calculation_method" TEXT NOT NULL,
    "amount_minor" INTEGER,
    "rate_basis_points" INTEGER,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "employee_salary_components_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "employee_salary_components_organization_id_salary_id_fkey" FOREIGN KEY ("organization_id", "salary_id") REFERENCES "employee_salaries" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "employee_salary_components_organization_id_component_id_fkey" FOREIGN KEY ("organization_id", "component_id") REFERENCES "payroll_components" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "employee_salary_events" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "salary_id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "from_status" TEXT,
    "to_status" TEXT,
    "reason" TEXT,
    "actor_id" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "hrEmployeeId" TEXT,
    CONSTRAINT "employee_salary_events_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "employee_salary_events_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "employee_salary_events_organization_id_salary_id_fkey" FOREIGN KEY ("organization_id", "salary_id") REFERENCES "employee_salaries" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "employee_salary_events_hrEmployeeId_fkey" FOREIGN KEY ("hrEmployeeId") REFERENCES "hr_employees" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "payroll_periods" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "period_key" TEXT NOT NULL,
    "frequency" TEXT NOT NULL DEFAULT 'MONTHLY',
    "start_date" DATETIME NOT NULL,
    "end_date" DATETIME NOT NULL,
    "payment_date" DATETIME NOT NULL,
    "cutoff_date" DATETIME NOT NULL,
    "currency_code" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "calculation_version" INTEGER NOT NULL DEFAULT 1,
    "version" INTEGER NOT NULL DEFAULT 1,
    "employee_count" INTEGER NOT NULL DEFAULT 0,
    "gross_minor" INTEGER NOT NULL DEFAULT 0,
    "deductions_minor" INTEGER NOT NULL DEFAULT 0,
    "net_minor" INTEGER NOT NULL DEFAULT 0,
    "base_gross_minor" INTEGER NOT NULL DEFAULT 0,
    "base_deductions_minor" INTEGER NOT NULL DEFAULT 0,
    "base_net_minor" INTEGER NOT NULL DEFAULT 0,
    "created_by" TEXT NOT NULL,
    "submitted_by" TEXT,
    "submitted_at" DATETIME,
    "approved_by" TEXT,
    "approved_at" DATETIME,
    "finalized_by" TEXT,
    "finalized_at" DATETIME,
    "paid_at" DATETIME,
    "reopen_reason" TEXT,
    "cancel_reason" TEXT,
    "notes" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "payroll_periods_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "payroll_periods_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "payroll_period_events" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "period_id" TEXT NOT NULL,
    "from_status" TEXT,
    "to_status" TEXT NOT NULL,
    "reason" TEXT,
    "actor_id" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "payroll_period_events_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "payroll_period_events_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "payroll_period_events_organization_id_period_id_fkey" FOREIGN KEY ("organization_id", "period_id") REFERENCES "payroll_periods" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "payroll_entries" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "period_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "salary_id" TEXT NOT NULL,
    "currency_code" TEXT NOT NULL,
    "exchange_rate_snapshot_id" TEXT,
    "exchange_rate" TEXT NOT NULL,
    "base_currency_code" TEXT NOT NULL,
    "basic_minor" INTEGER NOT NULL,
    "allowances_minor" INTEGER NOT NULL DEFAULT 0,
    "overtime_minor" INTEGER NOT NULL DEFAULT 0,
    "bonus_minor" INTEGER NOT NULL DEFAULT 0,
    "additions_minor" INTEGER NOT NULL DEFAULT 0,
    "gross_minor" INTEGER NOT NULL,
    "unpaid_leave_minor" INTEGER NOT NULL DEFAULT 0,
    "absence_minor" INTEGER NOT NULL DEFAULT 0,
    "late_minor" INTEGER NOT NULL DEFAULT 0,
    "other_deductions_minor" INTEGER NOT NULL DEFAULT 0,
    "deductions_minor" INTEGER NOT NULL,
    "net_minor" INTEGER NOT NULL,
    "base_basic_minor" INTEGER NOT NULL,
    "base_allowances_minor" INTEGER NOT NULL DEFAULT 0,
    "base_overtime_minor" INTEGER NOT NULL DEFAULT 0,
    "base_bonus_minor" INTEGER NOT NULL DEFAULT 0,
    "base_additions_minor" INTEGER NOT NULL DEFAULT 0,
    "base_gross_minor" INTEGER NOT NULL,
    "base_unpaid_leave_minor" INTEGER NOT NULL DEFAULT 0,
    "base_absence_minor" INTEGER NOT NULL DEFAULT 0,
    "base_late_minor" INTEGER NOT NULL DEFAULT 0,
    "base_other_deductions_minor" INTEGER NOT NULL DEFAULT 0,
    "base_deductions_minor" INTEGER NOT NULL,
    "base_net_minor" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'CALCULATED',
    "calculation_version" INTEGER NOT NULL,
    "calculation_snapshot" TEXT NOT NULL,
    "calculated_at" DATETIME NOT NULL,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "payroll_entries_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "payroll_entries_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "payroll_entries_organization_id_period_id_fkey" FOREIGN KEY ("organization_id", "period_id") REFERENCES "payroll_periods" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "payroll_entries_organization_id_employee_id_fkey" FOREIGN KEY ("organization_id", "employee_id") REFERENCES "hr_employees" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "payroll_entries_organization_id_salary_id_fkey" FOREIGN KEY ("organization_id", "salary_id") REFERENCES "employee_salaries" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "payroll_entry_components" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "entry_id" TEXT NOT NULL,
    "component_id" TEXT,
    "line_key" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "component_type" TEXT NOT NULL,
    "amount_minor" INTEGER NOT NULL,
    "base_amount_minor" INTEGER NOT NULL,
    "source_type" TEXT NOT NULL,
    "source_reference" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "payroll_entry_components_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "payroll_entry_components_organization_id_entry_id_fkey" FOREIGN KEY ("organization_id", "entry_id") REFERENCES "payroll_entries" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "payroll_entry_components_organization_id_component_id_fkey" FOREIGN KEY ("organization_id", "component_id") REFERENCES "payroll_components" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "payroll_input_references" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "entry_id" TEXT NOT NULL,
    "source_type" TEXT NOT NULL,
    "source_id" TEXT NOT NULL,
    "reference_date" DATETIME NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit" TEXT NOT NULL,
    "notes" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "payroll_input_references_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "payroll_input_references_organization_id_entry_id_fkey" FOREIGN KEY ("organization_id", "entry_id") REFERENCES "payroll_entries" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "payroll_adjustments" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "period_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "component_id" TEXT,
    "adjustment_type" TEXT NOT NULL,
    "amount_minor" INTEGER NOT NULL,
    "currency_code" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "requested_by" TEXT NOT NULL,
    "approved_by" TEXT,
    "approved_at" DATETIME,
    "applied_entry_id" TEXT,
    "attachment_id" TEXT,
    "idempotency_key" TEXT NOT NULL,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "payroll_adjustments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "payroll_adjustments_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "payroll_adjustments_organization_id_period_id_fkey" FOREIGN KEY ("organization_id", "period_id") REFERENCES "payroll_periods" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "payroll_adjustments_organization_id_employee_id_fkey" FOREIGN KEY ("organization_id", "employee_id") REFERENCES "hr_employees" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "payroll_adjustments_organization_id_component_id_fkey" FOREIGN KEY ("organization_id", "component_id") REFERENCES "payroll_components" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "payroll_payment_batches" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "period_id" TEXT NOT NULL,
    "batch_number" TEXT NOT NULL,
    "payment_date" DATETIME NOT NULL,
    "payment_method_id" TEXT NOT NULL,
    "currency_code" TEXT NOT NULL,
    "exchange_rate_snapshot_id" TEXT,
    "exchange_rate" TEXT NOT NULL,
    "base_currency_code" TEXT NOT NULL,
    "total_minor" INTEGER NOT NULL,
    "base_total_minor" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'INITIATED',
    "idempotency_key" TEXT NOT NULL,
    "initiated_by" TEXT NOT NULL,
    "notes" TEXT,
    "cancelled_by" TEXT,
    "cancelled_at" DATETIME,
    "cancel_reason" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "payroll_payment_batches_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "payroll_payment_batches_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "payroll_payment_batches_organization_id_period_id_fkey" FOREIGN KEY ("organization_id", "period_id") REFERENCES "payroll_periods" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "payroll_payments" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "batch_id" TEXT NOT NULL,
    "entry_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "amount_minor" INTEGER NOT NULL,
    "base_amount_minor" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'INITIATED',
    "reference" TEXT,
    "paid_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "payroll_payments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "payroll_payments_organization_id_batch_id_fkey" FOREIGN KEY ("organization_id", "batch_id") REFERENCES "payroll_payment_batches" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "payroll_payments_organization_id_entry_id_fkey" FOREIGN KEY ("organization_id", "entry_id") REFERENCES "payroll_entries" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "payslips" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "period_id" TEXT NOT NULL,
    "entry_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "currency_code" TEXT NOT NULL,
    "basic_minor" INTEGER NOT NULL,
    "allowances_minor" INTEGER NOT NULL DEFAULT 0,
    "additions_minor" INTEGER NOT NULL DEFAULT 0,
    "overtime_minor" INTEGER NOT NULL DEFAULT 0,
    "bonus_minor" INTEGER NOT NULL DEFAULT 0,
    "gross_minor" INTEGER NOT NULL,
    "deductions_minor" INTEGER NOT NULL,
    "net_minor" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'GENERATED',
    "generated_by" TEXT NOT NULL,
    "generated_at" DATETIME NOT NULL,
    "reprint_count" INTEGER NOT NULL DEFAULT 0,
    "cancelled_by" TEXT,
    "cancelled_at" DATETIME,
    "cancel_reason" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "payslips_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "payslips_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "payslips_organization_id_period_id_fkey" FOREIGN KEY ("organization_id", "period_id") REFERENCES "payroll_periods" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "payslips_organization_id_entry_id_fkey" FOREIGN KEY ("organization_id", "entry_id") REFERENCES "payroll_entries" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "payslips_organization_id_employee_id_fkey" FOREIGN KEY ("organization_id", "employee_id") REFERENCES "hr_employees" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "payslip_events" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "payslip_id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "actor_id" TEXT NOT NULL,
    "reason" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "payslip_events_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "payslip_events_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "payslip_events_organization_id_payslip_id_fkey" FOREIGN KEY ("organization_id", "payslip_id") REFERENCES "payslips" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "payroll_settings_organization_id_branch_id_key" ON "payroll_settings"("organization_id", "branch_id");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_settings_organization_id_id_key" ON "payroll_settings"("organization_id", "id");

-- CreateIndex
CREATE INDEX "payroll_components_organization_id_is_active_sort_order_idx" ON "payroll_components"("organization_id", "is_active", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_components_organization_id_code_key" ON "payroll_components"("organization_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_components_organization_id_id_key" ON "payroll_components"("organization_id", "id");

-- CreateIndex
CREATE INDEX "salary_structures_organization_id_status_effective_from_idx" ON "salary_structures"("organization_id", "status", "effective_from");

-- CreateIndex
CREATE UNIQUE INDEX "salary_structures_organization_id_code_key" ON "salary_structures"("organization_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "salary_structures_organization_id_id_key" ON "salary_structures"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "salary_structure_components_structure_id_component_id_key" ON "salary_structure_components"("structure_id", "component_id");

-- CreateIndex
CREATE UNIQUE INDEX "salary_structure_components_organization_id_id_key" ON "salary_structure_components"("organization_id", "id");

-- CreateIndex
CREATE INDEX "employee_salaries_organization_id_employee_id_effective_from_idx" ON "employee_salaries"("organization_id", "employee_id", "effective_from");

-- CreateIndex
CREATE INDEX "employee_salaries_organization_id_branch_id_status_idx" ON "employee_salaries"("organization_id", "branch_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "employee_salaries_organization_id_id_key" ON "employee_salaries"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "employee_salary_components_salary_id_code_key" ON "employee_salary_components"("salary_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "employee_salary_components_organization_id_id_key" ON "employee_salary_components"("organization_id", "id");

-- CreateIndex
CREATE INDEX "employee_salary_events_organization_id_salary_id_created_at_idx" ON "employee_salary_events"("organization_id", "salary_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "employee_salary_events_organization_id_id_key" ON "employee_salary_events"("organization_id", "id");

-- CreateIndex
CREATE INDEX "payroll_periods_organization_id_branch_id_status_start_date_idx" ON "payroll_periods"("organization_id", "branch_id", "status", "start_date");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_periods_organization_id_branch_id_period_key_key" ON "payroll_periods"("organization_id", "branch_id", "period_key");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_periods_organization_id_branch_id_code_key" ON "payroll_periods"("organization_id", "branch_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_periods_organization_id_id_key" ON "payroll_periods"("organization_id", "id");

-- CreateIndex
CREATE INDEX "payroll_period_events_organization_id_period_id_created_at_idx" ON "payroll_period_events"("organization_id", "period_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_period_events_organization_id_id_key" ON "payroll_period_events"("organization_id", "id");

-- CreateIndex
CREATE INDEX "payroll_entries_organization_id_branch_id_status_idx" ON "payroll_entries"("organization_id", "branch_id", "status");

-- CreateIndex
CREATE INDEX "payroll_entries_organization_id_employee_id_period_id_idx" ON "payroll_entries"("organization_id", "employee_id", "period_id");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_entries_organization_id_period_id_employee_id_calculation_version_key" ON "payroll_entries"("organization_id", "period_id", "employee_id", "calculation_version");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_entries_organization_id_id_key" ON "payroll_entries"("organization_id", "id");

-- CreateIndex
CREATE INDEX "payroll_entry_components_organization_id_entry_id_component_type_idx" ON "payroll_entry_components"("organization_id", "entry_id", "component_type");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_entry_components_entry_id_line_key_key" ON "payroll_entry_components"("entry_id", "line_key");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_entry_components_organization_id_id_key" ON "payroll_entry_components"("organization_id", "id");

-- CreateIndex
CREATE INDEX "payroll_input_references_organization_id_entry_id_idx" ON "payroll_input_references"("organization_id", "entry_id");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_input_references_entry_id_source_type_source_id_key" ON "payroll_input_references"("entry_id", "source_type", "source_id");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_input_references_organization_id_id_key" ON "payroll_input_references"("organization_id", "id");

-- CreateIndex
CREATE INDEX "payroll_adjustments_organization_id_period_id_employee_id_status_idx" ON "payroll_adjustments"("organization_id", "period_id", "employee_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_adjustments_organization_id_idempotency_key_key" ON "payroll_adjustments"("organization_id", "idempotency_key");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_adjustments_organization_id_id_key" ON "payroll_adjustments"("organization_id", "id");

-- CreateIndex
CREATE INDEX "payroll_payment_batches_organization_id_period_id_status_idx" ON "payroll_payment_batches"("organization_id", "period_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_payment_batches_organization_id_batch_number_key" ON "payroll_payment_batches"("organization_id", "batch_number");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_payment_batches_organization_id_idempotency_key_key" ON "payroll_payment_batches"("organization_id", "idempotency_key");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_payment_batches_organization_id_id_key" ON "payroll_payment_batches"("organization_id", "id");

-- CreateIndex
CREATE INDEX "payroll_payments_organization_id_employee_id_status_idx" ON "payroll_payments"("organization_id", "employee_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_payments_batch_id_entry_id_key" ON "payroll_payments"("batch_id", "entry_id");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_payments_organization_id_id_key" ON "payroll_payments"("organization_id", "id");

-- CreateIndex
CREATE INDEX "payslips_organization_id_employee_id_period_id_idx" ON "payslips"("organization_id", "employee_id", "period_id");

-- CreateIndex
CREATE UNIQUE INDEX "payslips_organization_id_entry_id_key" ON "payslips"("organization_id", "entry_id");

-- CreateIndex
CREATE UNIQUE INDEX "payslips_organization_id_reference_key" ON "payslips"("organization_id", "reference");

-- CreateIndex
CREATE UNIQUE INDEX "payslips_organization_id_id_key" ON "payslips"("organization_id", "id");

-- CreateIndex
CREATE INDEX "payslip_events_organization_id_payslip_id_created_at_idx" ON "payslip_events"("organization_id", "payslip_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "payslip_events_organization_id_id_key" ON "payslip_events"("organization_id", "id");


-- ---------------------------------------------------------------------------
-- Payroll integrity triggers. Amounts are integer minor units and payroll
-- snapshots cannot be deleted once finalized or superseded.
-- ---------------------------------------------------------------------------
CREATE TRIGGER "payroll_settings_validate"
BEFORE INSERT ON "payroll_settings"
WHEN NEW."working_days_per_month" < 1
  OR NEW."working_days_per_month" > 31
  OR NEW."working_hours_per_day" < 1
  OR NEW."working_hours_per_day" > 24
  OR NEW."cutoff_day" < 1
  OR NEW."cutoff_day" > 31
  OR NEW."unpaid_leave_deduction_basis_points" < 0
  OR NEW."absence_deduction_basis_points" < 0
  OR NEW."late_deduction_per_minute_minor" < 0
  OR NEW."early_deduction_per_minute_minor" < 0
  OR NEW."overtime_rate_basis_points" < 0
  OR NEW."rounding_mode" NOT IN ('half_up','half_even','down','up')
BEGIN SELECT RAISE(ABORT, 'invalid payroll setting'); END;

CREATE TRIGGER "payroll_settings_validate_update"
BEFORE UPDATE ON "payroll_settings"
WHEN NEW."working_days_per_month" < 1
  OR NEW."working_days_per_month" > 31
  OR NEW."working_hours_per_day" < 1
  OR NEW."working_hours_per_day" > 24
  OR NEW."cutoff_day" < 1
  OR NEW."cutoff_day" > 31
  OR NEW."unpaid_leave_deduction_basis_points" < 0
  OR NEW."absence_deduction_basis_points" < 0
  OR NEW."late_deduction_per_minute_minor" < 0
  OR NEW."early_deduction_per_minute_minor" < 0
  OR NEW."overtime_rate_basis_points" < 0
  OR NEW."rounding_mode" NOT IN ('half_up','half_even','down','up')
BEGIN SELECT RAISE(ABORT, 'invalid payroll setting'); END;

CREATE TRIGGER "payroll_components_validate"
BEFORE INSERT ON "payroll_components"
WHEN NEW."component_type" NOT IN ('FIXED_ALLOWANCE','VARIABLE_EARNING','DEDUCTION','OVERTIME','BONUS','ADJUSTMENT','UNPAID_LEAVE','ABSENCE')
  OR NEW."calculation_method" NOT IN ('FIXED','PERCENT_BASIC','PER_DAY','PER_HOUR','MANUAL')
BEGIN SELECT RAISE(ABORT, 'invalid payroll component'); END;

CREATE TRIGGER "payroll_components_validate_update"
BEFORE UPDATE ON "payroll_components"
WHEN NEW."component_type" NOT IN ('FIXED_ALLOWANCE','VARIABLE_EARNING','DEDUCTION','OVERTIME','BONUS','ADJUSTMENT','UNPAID_LEAVE','ABSENCE')
  OR NEW."calculation_method" NOT IN ('FIXED','PERCENT_BASIC','PER_DAY','PER_HOUR','MANUAL')
BEGIN SELECT RAISE(ABORT, 'invalid payroll component'); END;

CREATE TRIGGER "salary_structures_validate"
BEFORE INSERT ON "salary_structures"
WHEN NEW."status" NOT IN ('DRAFT','ACTIVE','INACTIVE')
  OR (NEW."effective_to" IS NOT NULL AND NEW."effective_to" < NEW."effective_from")
BEGIN SELECT RAISE(ABORT, 'invalid salary structure'); END;

CREATE TRIGGER "salary_structures_validate_update"
BEFORE UPDATE ON "salary_structures"
WHEN NEW."status" NOT IN ('DRAFT','ACTIVE','INACTIVE')
  OR (NEW."effective_to" IS NOT NULL AND NEW."effective_to" < NEW."effective_from")
BEGIN SELECT RAISE(ABORT, 'invalid salary structure'); END;

CREATE TRIGGER "salary_structure_components_validate"
BEFORE INSERT ON "salary_structure_components"
WHEN (NEW."amount_minor" IS NOT NULL AND NEW."amount_minor" < 0)
  OR (NEW."rate_basis_points" IS NOT NULL AND NEW."rate_basis_points" < 0)
  OR (NEW."calculation_method" NOT IN ('FIXED','PERCENT_BASIC','PER_DAY','PER_HOUR','MANUAL'))
BEGIN SELECT RAISE(ABORT, 'invalid salary structure component'); END;

CREATE TRIGGER "employee_salaries_validate"
BEFORE INSERT ON "employee_salaries"
WHEN NEW."basic_salary_minor" < 0
  OR NEW."status" NOT IN ('ACTIVE','SUSPENDED','ENDED')
  OR (NEW."effective_to" IS NOT NULL AND NEW."effective_to" < NEW."effective_from")
BEGIN SELECT RAISE(ABORT, 'invalid employee salary'); END;

CREATE TRIGGER "employee_salaries_validate_update"
BEFORE UPDATE ON "employee_salaries"
WHEN NEW."basic_salary_minor" < 0
  OR NEW."status" NOT IN ('ACTIVE','SUSPENDED','ENDED')
  OR (NEW."effective_to" IS NOT NULL AND NEW."effective_to" < NEW."effective_from")
BEGIN SELECT RAISE(ABORT, 'invalid employee salary'); END;

CREATE TRIGGER "employee_salary_components_validate"
BEFORE INSERT ON "employee_salary_components"
WHEN (NEW."amount_minor" IS NOT NULL AND NEW."amount_minor" < 0)
  OR (NEW."rate_basis_points" IS NOT NULL AND NEW."rate_basis_points" < 0)
  OR (NEW."calculation_method" NOT IN ('FIXED','PERCENT_BASIC','PER_DAY','PER_HOUR','MANUAL'))
BEGIN SELECT RAISE(ABORT, 'invalid employee salary component'); END;

CREATE TRIGGER "payroll_periods_validate"
BEFORE INSERT ON "payroll_periods"
WHEN NEW."end_date" < NEW."start_date"
  OR NEW."cutoff_date" < NEW."start_date"
  OR NEW."cutoff_date" > NEW."end_date"
  OR NEW."status" NOT IN ('DRAFT','UNDER_REVIEW','RETURNED','APPROVED','FINALIZED','PAYMENT_IN_PROGRESS','PAID','CANCELLED')
  OR NEW."gross_minor" < 0
  OR NEW."deductions_minor" < 0
  OR NEW."net_minor" < 0
  OR NEW."base_gross_minor" < 0
  OR NEW."base_deductions_minor" < 0
  OR NEW."base_net_minor" < 0
BEGIN SELECT RAISE(ABORT, 'invalid payroll period'); END;

CREATE TRIGGER "payroll_periods_validate_update"
BEFORE UPDATE ON "payroll_periods"
WHEN NEW."end_date" < NEW."start_date"
  OR NEW."cutoff_date" < NEW."start_date"
  OR NEW."cutoff_date" > NEW."end_date"
  OR NEW."status" NOT IN ('DRAFT','UNDER_REVIEW','RETURNED','APPROVED','FINALIZED','PAYMENT_IN_PROGRESS','PAID','CANCELLED')
  OR NEW."gross_minor" < 0
  OR NEW."deductions_minor" < 0
  OR NEW."net_minor" < 0
  OR NEW."base_gross_minor" < 0
  OR NEW."base_deductions_minor" < 0
  OR NEW."base_net_minor" < 0
BEGIN SELECT RAISE(ABORT, 'invalid payroll period'); END;

CREATE TRIGGER "payroll_entries_validate"
BEFORE INSERT ON "payroll_entries"
WHEN NEW."basic_minor" < 0
  OR NEW."allowances_minor" < 0
  OR NEW."overtime_minor" < 0
  OR NEW."bonus_minor" < 0
  OR NEW."additions_minor" < 0
  OR NEW."gross_minor" < 0
  OR NEW."unpaid_leave_minor" < 0
  OR NEW."absence_minor" < 0
  OR NEW."late_minor" < 0
  OR NEW."other_deductions_minor" < 0
  OR NEW."deductions_minor" < 0
  OR NEW."net_minor" < 0
  OR NEW."gross_minor" <> NEW."basic_minor" + NEW."allowances_minor" + NEW."overtime_minor" + NEW."bonus_minor" + NEW."additions_minor"
  OR NEW."deductions_minor" <> NEW."unpaid_leave_minor" + NEW."absence_minor" + NEW."late_minor" + NEW."other_deductions_minor"
  OR NEW."net_minor" <> NEW."gross_minor" - NEW."deductions_minor"
  OR NEW."status" NOT IN ('CALCULATED','FINALIZED','SUPERSEDED','EXCLUDED')
BEGIN SELECT RAISE(ABORT, 'invalid payroll entry'); END;

CREATE TRIGGER "payroll_entries_validate_update"
BEFORE UPDATE ON "payroll_entries"
WHEN NEW."basic_minor" < 0
  OR NEW."allowances_minor" < 0
  OR NEW."overtime_minor" < 0
  OR NEW."bonus_minor" < 0
  OR NEW."additions_minor" < 0
  OR NEW."gross_minor" < 0
  OR NEW."unpaid_leave_minor" < 0
  OR NEW."absence_minor" < 0
  OR NEW."late_minor" < 0
  OR NEW."other_deductions_minor" < 0
  OR NEW."deductions_minor" < 0
  OR NEW."net_minor" < 0
  OR NEW."gross_minor" <> NEW."basic_minor" + NEW."allowances_minor" + NEW."overtime_minor" + NEW."bonus_minor" + NEW."additions_minor"
  OR NEW."deductions_minor" <> NEW."unpaid_leave_minor" + NEW."absence_minor" + NEW."late_minor" + NEW."other_deductions_minor"
  OR NEW."net_minor" <> NEW."gross_minor" - NEW."deductions_minor"
  OR NEW."status" NOT IN ('CALCULATED','FINALIZED','SUPERSEDED','EXCLUDED')
BEGIN SELECT RAISE(ABORT, 'invalid payroll entry'); END;

CREATE TRIGGER "payroll_entries_no_delete_finalized"
BEFORE DELETE ON "payroll_entries"
WHEN OLD."status" IN ('FINALIZED','SUPERSEDED')
BEGIN SELECT RAISE(ABORT, 'finalized payroll entries cannot be deleted'); END;

CREATE TRIGGER "payroll_entry_components_validate"
BEFORE INSERT ON "payroll_entry_components"
WHEN NEW."amount_minor" < 0
  OR NEW."base_amount_minor" < 0
  OR NEW."component_type" NOT IN ('BASIC','FIXED_ALLOWANCE','VARIABLE_EARNING','DEDUCTION','OVERTIME','BONUS','ADJUSTMENT','UNPAID_LEAVE','ABSENCE')
BEGIN SELECT RAISE(ABORT, 'invalid payroll entry component'); END;

CREATE TRIGGER "payroll_input_references_validate"
BEFORE INSERT ON "payroll_input_references"
WHEN NEW."quantity" < 0
  OR NEW."source_type" NOT IN ('ATTENDANCE','LEAVE')
BEGIN SELECT RAISE(ABORT, 'invalid payroll input reference'); END;

CREATE TRIGGER "payroll_adjustments_validate"
BEFORE INSERT ON "payroll_adjustments"
WHEN NEW."amount_minor" <= 0
  OR NEW."status" NOT IN ('DRAFT','SUBMITTED','APPROVED','REJECTED','APPLIED','CANCELLED')
  OR NEW."adjustment_type" NOT IN ('OVERTIME','BONUS','INCENTIVE','TEMPORARY_ALLOWANCE','RETROACTIVE','CORRECTION','DEDUCTION','PENALTY')
BEGIN SELECT RAISE(ABORT, 'invalid payroll adjustment'); END;

CREATE TRIGGER "payroll_adjustments_validate_update"
BEFORE UPDATE ON "payroll_adjustments"
WHEN NEW."amount_minor" <= 0
  OR NEW."status" NOT IN ('DRAFT','SUBMITTED','APPROVED','REJECTED','APPLIED','CANCELLED')
  OR NEW."adjustment_type" NOT IN ('OVERTIME','BONUS','INCENTIVE','TEMPORARY_ALLOWANCE','RETROACTIVE','CORRECTION','DEDUCTION','PENALTY')
BEGIN SELECT RAISE(ABORT, 'invalid payroll adjustment'); END;

CREATE TRIGGER "payroll_payment_batches_validate"
BEFORE INSERT ON "payroll_payment_batches"
WHEN NEW."total_minor" < 0
  OR NEW."base_total_minor" < 0
  OR NEW."status" NOT IN ('INITIATED','CANCELLED')
BEGIN SELECT RAISE(ABORT, 'invalid payroll payment batch'); END;

CREATE TRIGGER "payroll_payment_batches_validate_update"
BEFORE UPDATE ON "payroll_payment_batches"
WHEN NEW."total_minor" < 0
  OR NEW."base_total_minor" < 0
  OR NEW."status" NOT IN ('INITIATED','CANCELLED')
BEGIN SELECT RAISE(ABORT, 'invalid payroll payment batch'); END;

CREATE TRIGGER "payroll_payments_validate"
BEFORE INSERT ON "payroll_payments"
WHEN NEW."amount_minor" < 0
  OR NEW."base_amount_minor" < 0
  OR NEW."status" NOT IN ('INITIATED','CANCELLED')
BEGIN SELECT RAISE(ABORT, 'invalid payroll payment'); END;

CREATE TRIGGER "payslips_validate"
BEFORE INSERT ON "payslips"
WHEN NEW."basic_minor" < 0
  OR NEW."allowances_minor" < 0
  OR NEW."additions_minor" < 0
  OR NEW."overtime_minor" < 0
  OR NEW."bonus_minor" < 0
  OR NEW."gross_minor" < 0
  OR NEW."deductions_minor" < 0
  OR NEW."net_minor" < 0
  OR NEW."gross_minor" <> NEW."basic_minor" + NEW."allowances_minor" + NEW."additions_minor" + NEW."overtime_minor" + NEW."bonus_minor"
  OR NEW."net_minor" <> NEW."gross_minor" - NEW."deductions_minor"
  OR NEW."status" NOT IN ('GENERATED','REPRINTED','CANCELLED','SUPERSEDED')
BEGIN SELECT RAISE(ABORT, 'invalid payslip'); END;

CREATE TRIGGER "payslips_validate_update"
BEFORE UPDATE ON "payslips"
WHEN NEW."basic_minor" < 0
  OR NEW."allowances_minor" < 0
  OR NEW."additions_minor" < 0
  OR NEW."overtime_minor" < 0
  OR NEW."bonus_minor" < 0
  OR NEW."gross_minor" < 0
  OR NEW."deductions_minor" < 0
  OR NEW."net_minor" < 0
  OR NEW."gross_minor" <> NEW."basic_minor" + NEW."allowances_minor" + NEW."additions_minor" + NEW."overtime_minor" + NEW."bonus_minor"
  OR NEW."net_minor" <> NEW."gross_minor" - NEW."deductions_minor"
  OR NEW."status" NOT IN ('GENERATED','REPRINTED','CANCELLED','SUPERSEDED')
BEGIN SELECT RAISE(ABORT, 'invalid payslip'); END;

-- ---------------------------------------------------------------------------
-- Payroll permissions. Both ADMIN and administrator receive all codes; the
-- staff role receives only self-service payslip visibility.
-- ---------------------------------------------------------------------------
INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description") VALUES
('perm-payroll-dashboard-view','payroll.dashboard.view','payroll.dashboard','view','branch','View payroll dashboard','عرض لوحة الرواتب','View payroll totals and workflow status.'),
('perm-payroll-settings-manage','payroll.settings.manage','payroll.settings','manage','branch','Manage payroll settings','إدارة إعدادات الرواتب','Configure payroll frequency, numbering, rounding, cutoff, deduction, and overtime policies.'),
('perm-payroll-structure-manage','payroll.structure.manage','payroll.structure','manage','branch','Manage salary structures','إدارة هياكل الرواتب','Create payroll components and reusable salary structures.'),
('perm-payroll-salary-view','payroll.salary.view','payroll.salary','view','branch','View employee salaries','عرض رواتب الموظفين','View confidential employee salary assignments and history.'),
('perm-payroll-salary-modify','payroll.salary.modify','payroll.salary','update','branch','Modify employee salaries','تعديل رواتب الموظفين','Assign, revise, suspend, resume, and end employee salary records.'),
('perm-payroll-process','payroll.process','payroll.period','manage','branch','Process payroll','معالجة الرواتب','Create periods, select eligible employees, and generate calculations.'),
('perm-payroll-review','payroll.review','payroll.period','view','branch','Review payroll','مراجعة الرواتب','Review calculated payroll entries and exceptions.'),
('perm-payroll-approve','payroll.approve','payroll.period','approve','branch','Approve payroll','اعتماد الرواتب','Approve or return payroll periods for correction.'),
('perm-payroll-finalize','payroll.finalize','payroll.period','approve','branch','Finalize payroll','إنهاء الرواتب','Finalize approved payroll and generate payslips.'),
('perm-payroll-reopen','payroll.reopen','payroll.period','manage','branch','Reopen finalized payroll','إعادة فتح الرواتب النهائية','Reopen finalized payroll with a reason while preserving prior snapshots.'),
('perm-payroll-adjustment-manage','payroll.adjustment.manage','payroll.adjustment','manage','branch','Manage payroll adjustments','إدارة تسويات الرواتب','Create and submit overtime, bonus, incentive, and deduction adjustments.'),
('perm-payroll-adjustment-approve','payroll.adjustment.approve','payroll.adjustment','approve','branch','Approve payroll adjustments','اعتماد تسويات الرواتب','Approve or reject payroll adjustments.'),
('perm-payroll-advance-manage','payroll.advance.manage','payroll.advance','manage','branch','Manage payroll advances','إدارة سلف الرواتب','Reserved for an approved advances and loans integration; not implemented in Task 018.'),
('perm-payroll-payslip-view','payroll.payslip.view','payroll.payslip','view','branch','View payroll payslips','عرض قسائم الرواتب','View and print authorized employee payslips.'),
('perm-payroll-payslip-generate','payroll.payslip.generate','payroll.payslip','manage','branch','Generate and reprint payslips','إنشاء وإعادة طباعة قسائم الرواتب','Generate, reprint, cancel, and supersede payslips.'),
('perm-payroll-payment-initiate','payroll.payment.initiate','payroll.payment','manage','branch','Initiate payroll payments','بدء مدفوعات الرواتب','Prepare payroll payment batches without posting to the finance ledger.'),
('perm-payroll-report-view','payroll.report.view','payroll.report','view','branch','View payroll reports','عرض تقارير الرواتب','View confidential payroll reports.'),
('perm-payroll-report-export','payroll.report.export','payroll.report','export','branch','Export payroll reports','تصدير تقارير الرواتب','Export confidential payroll reports to CSV.'),
('perm-payroll-self-view','payroll.self.view','payroll.self','view','branch','View own payroll information','عرض معلومات الراتب الشخصية','View own payslips and payroll payment references.');

INSERT OR IGNORE INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
CROSS JOIN "permissions" p
WHERE r."code" IN ('ADMIN', 'administrator')
  AND p."code" LIKE 'payroll.%';

INSERT OR IGNORE INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
CROSS JOIN "permissions" p
WHERE r."code" = 'staff'
  AND p."code" = 'payroll.self.view';
