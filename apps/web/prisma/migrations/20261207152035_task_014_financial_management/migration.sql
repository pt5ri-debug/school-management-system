-- CreateTable
CREATE TABLE "finance_configurations" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "default_currency_code" TEXT NOT NULL,
    "allow_advance_payments" BOOLEAN NOT NULL DEFAULT false,
    "allow_cross_currency_allocation" BOOLEAN NOT NULL DEFAULT false,
    "require_discount_approval" BOOLEAN NOT NULL DEFAULT true,
    "require_refund_approval" BOOLEAN NOT NULL DEFAULT true,
    "require_reversal_approval" BOOLEAN NOT NULL DEFAULT true,
    "invoice_prefix" TEXT NOT NULL DEFAULT 'INV',
    "receipt_prefix" TEXT NOT NULL DEFAULT 'RCP',
    "credit_note_prefix" TEXT NOT NULL DEFAULT 'CRN',
    "refund_prefix" TEXT NOT NULL DEFAULT 'REF',
    "document_padding" INTEGER NOT NULL DEFAULT 5,
    "updated_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "finance_configurations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "finance_configurations_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "finance_configurations_default_currency_code_fkey" FOREIGN KEY ("default_currency_code") REFERENCES "currencies" ("code") ON DELETE RESTRICT ON UPDATE RESTRICT
);

-- CreateTable
CREATE TABLE "academic_year_finance_configurations" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "academic_year_id" TEXT NOT NULL,
    "default_currency_code" TEXT NOT NULL,
    "invoice_due_days" INTEGER NOT NULL DEFAULT 30,
    "allow_installments" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "updated_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "academic_year_finance_configurations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "academic_year_finance_configurations_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "academic_year_finance_configurations_organization_id_academic_year_id_fkey" FOREIGN KEY ("organization_id", "academic_year_id") REFERENCES "academic_years" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "academic_year_finance_configurations_default_currency_code_fkey" FOREIGN KEY ("default_currency_code") REFERENCES "currencies" ("code") ON DELETE RESTRICT ON UPDATE RESTRICT
);

-- CreateTable
CREATE TABLE "finance_number_sequences" (
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "document_type" TEXT NOT NULL,
    "prefix" TEXT NOT NULL,
    "next_number" INTEGER NOT NULL DEFAULT 1,
    "padding" INTEGER NOT NULL DEFAULT 5,
    "updated_at" DATETIME NOT NULL,

    PRIMARY KEY ("organization_id", "branch_id", "document_type"),
    CONSTRAINT "finance_number_sequences_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "finance_number_sequences_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "fee_categories" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "fee_categories_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "fee_items" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "category_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "fee_items_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "fee_items_organization_id_category_id_fkey" FOREIGN KEY ("organization_id", "category_id") REFERENCES "fee_categories" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "payment_methods" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'CASH',
    "is_cash" BOOLEAN NOT NULL DEFAULT true,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "payment_methods_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "fee_structures" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "academic_year_id" TEXT NOT NULL,
    "stage_id" TEXT,
    "grade_id" TEXT,
    "section_id" TEXT,
    "student_category" TEXT,
    "scope_key" TEXT NOT NULL,
    "fee_item_id" TEXT NOT NULL,
    "currency_code" TEXT NOT NULL,
    "amount_minor" INTEGER NOT NULL,
    "first_due_date" DATETIME NOT NULL,
    "installment_count" INTEGER NOT NULL DEFAULT 1,
    "installment_interval_days" INTEGER NOT NULL DEFAULT 30,
    "notes" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "fee_structures_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "fee_structures_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "fee_structures_organization_id_academic_year_id_fkey" FOREIGN KEY ("organization_id", "academic_year_id") REFERENCES "academic_years" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "fee_structures_organization_id_stage_id_fkey" FOREIGN KEY ("organization_id", "stage_id") REFERENCES "educational_stages" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "fee_structures_organization_id_grade_id_fkey" FOREIGN KEY ("organization_id", "grade_id") REFERENCES "grades" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "fee_structures_organization_id_section_id_fkey" FOREIGN KEY ("organization_id", "section_id") REFERENCES "sections" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "fee_structures_organization_id_fee_item_id_fkey" FOREIGN KEY ("organization_id", "fee_item_id") REFERENCES "fee_items" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "fee_structures_currency_code_fkey" FOREIGN KEY ("currency_code") REFERENCES "currencies" ("code") ON DELETE RESTRICT ON UPDATE RESTRICT
);

-- CreateTable
CREATE TABLE "fee_structure_installments" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "fee_structure_id" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "due_date" DATETIME NOT NULL,
    "amount_minor" INTEGER NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "fee_structure_installments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "fee_structure_installments_organization_id_fee_structure_id_fkey" FOREIGN KEY ("organization_id", "fee_structure_id") REFERENCES "fee_structures" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "student_fee_assignments" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "fee_structure_id" TEXT NOT NULL,
    "custom_amount_minor" INTEGER,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'REQUESTED',
    "requested_by" TEXT NOT NULL,
    "approved_by" TEXT,
    "approved_at" DATETIME,
    "rejection_reason" TEXT,
    "effective_from" DATETIME NOT NULL,
    "effective_to" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "student_fee_assignments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "student_fee_assignments_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_fee_assignments_organization_id_student_id_fkey" FOREIGN KEY ("organization_id", "student_id") REFERENCES "students" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_fee_assignments_organization_id_fee_structure_id_fkey" FOREIGN KEY ("organization_id", "fee_structure_id") REFERENCES "fee_structures" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "student_finance_profiles" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "category" TEXT,
    "notes" TEXT,
    "updated_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "student_finance_profiles_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "student_finance_profiles_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_finance_profiles_organization_id_student_id_fkey" FOREIGN KEY ("organization_id", "student_id") REFERENCES "students" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "student_discounts" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "fee_item_id" TEXT,
    "invoice_id" TEXT,
    "type" TEXT NOT NULL,
    "amount_minor" INTEGER,
    "basis_points" INTEGER,
    "reason" TEXT NOT NULL,
    "effective_from" DATETIME NOT NULL,
    "effective_to" DATETIME,
    "status" TEXT NOT NULL DEFAULT 'REQUESTED',
    "requested_by" TEXT NOT NULL,
    "approved_by" TEXT,
    "approved_at" DATETIME,
    "rejection_reason" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "student_discounts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "student_discounts_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_discounts_organization_id_student_id_fkey" FOREIGN KEY ("organization_id", "student_id") REFERENCES "students" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_discounts_organization_id_fee_item_id_fkey" FOREIGN KEY ("organization_id", "fee_item_id") REFERENCES "fee_items" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "student_discounts_organization_id_invoice_id_fkey" FOREIGN KEY ("organization_id", "invoice_id") REFERENCES "invoices" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "exchange_rate_snapshots" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT,
    "base_currency_code" TEXT NOT NULL,
    "quote_currency_code" TEXT NOT NULL,
    "rate" TEXT NOT NULL,
    "effective_date" DATETIME NOT NULL,
    "source_type" TEXT NOT NULL DEFAULT 'CONFIGURED',
    "source_reference" TEXT,
    "exchange_rate_id" TEXT,
    "captured_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "exchange_rate_snapshots_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "exchange_rate_snapshots_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "exchange_rate_snapshots_base_currency_code_fkey" FOREIGN KEY ("base_currency_code") REFERENCES "currencies" ("code") ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT "exchange_rate_snapshots_quote_currency_code_fkey" FOREIGN KEY ("quote_currency_code") REFERENCES "currencies" ("code") ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT "exchange_rate_snapshots_exchange_rate_id_fkey" FOREIGN KEY ("exchange_rate_id") REFERENCES "exchange_rates" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "invoices" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "academic_year_id" TEXT NOT NULL,
    "invoice_number" TEXT NOT NULL,
    "billing_period_key" TEXT NOT NULL,
    "issue_date" DATETIME,
    "due_date" DATETIME NOT NULL,
    "currency_code" TEXT NOT NULL,
    "exchange_rate_snapshot_id" TEXT,
    "exchange_rate" TEXT NOT NULL,
    "base_currency_code" TEXT NOT NULL,
    "base_subtotal_minor" INTEGER NOT NULL,
    "base_discount_minor" INTEGER NOT NULL,
    "base_total_minor" INTEGER NOT NULL,
    "subtotal_minor" INTEGER NOT NULL,
    "discount_minor" INTEGER NOT NULL,
    "total_minor" INTEGER NOT NULL,
    "paid_minor" INTEGER NOT NULL DEFAULT 0,
    "adjustment_minor" INTEGER NOT NULL DEFAULT 0,
    "base_adjustment_minor" INTEGER NOT NULL DEFAULT 0,
    "balance_minor" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "source" TEXT NOT NULL DEFAULT 'MANUAL',
    "notes" TEXT,
    "cancel_reason" TEXT,
    "cancelled_by" TEXT,
    "cancelled_at" DATETIME,
    "issued_by" TEXT,
    "issued_at" DATETIME,
    "created_by" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "invoices_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "invoices_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "invoices_organization_id_student_id_fkey" FOREIGN KEY ("organization_id", "student_id") REFERENCES "students" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "invoices_organization_id_academic_year_id_fkey" FOREIGN KEY ("organization_id", "academic_year_id") REFERENCES "academic_years" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "invoices_currency_code_fkey" FOREIGN KEY ("currency_code") REFERENCES "currencies" ("code") ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT "invoices_exchange_rate_snapshot_id_fkey" FOREIGN KEY ("exchange_rate_snapshot_id") REFERENCES "exchange_rate_snapshots" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "invoice_lines" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "invoice_id" TEXT NOT NULL,
    "line_key" TEXT NOT NULL,
    "fee_item_id" TEXT NOT NULL,
    "fee_structure_id" TEXT,
    "description_en" TEXT NOT NULL,
    "description_ar" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "amount_minor" INTEGER NOT NULL,
    "discount_minor" INTEGER NOT NULL DEFAULT 0,
    "net_amount_minor" INTEGER NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "invoice_lines_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "invoice_lines_organization_id_invoice_id_fkey" FOREIGN KEY ("organization_id", "invoice_id") REFERENCES "invoices" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "invoice_lines_organization_id_fee_item_id_fkey" FOREIGN KEY ("organization_id", "fee_item_id") REFERENCES "fee_items" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "invoice_lines_organization_id_fee_structure_id_fkey" FOREIGN KEY ("organization_id", "fee_structure_id") REFERENCES "fee_structures" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "invoice_installments" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "invoice_id" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "due_date" DATETIME NOT NULL,
    "amount_minor" INTEGER NOT NULL,
    "paid_minor" INTEGER NOT NULL DEFAULT 0,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "invoice_installments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "invoice_installments_organization_id_invoice_id_fkey" FOREIGN KEY ("organization_id", "invoice_id") REFERENCES "invoices" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "payments" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "receipt_number" TEXT NOT NULL,
    "payment_date" DATETIME NOT NULL,
    "payment_method_id" TEXT NOT NULL,
    "currency_code" TEXT NOT NULL,
    "exchange_rate_snapshot_id" TEXT,
    "exchange_rate" TEXT NOT NULL,
    "base_currency_code" TEXT NOT NULL,
    "amount_minor" INTEGER NOT NULL,
    "base_amount_minor" INTEGER NOT NULL,
    "unallocated_minor" INTEGER NOT NULL DEFAULT 0,
    "reference" TEXT,
    "cashier_id" TEXT NOT NULL,
    "cashier_session_id" TEXT,
    "notes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'CONFIRMED',
    "idempotency_key" TEXT NOT NULL,
    "reversed_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "payments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "payments_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "payments_organization_id_student_id_fkey" FOREIGN KEY ("organization_id", "student_id") REFERENCES "students" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "payments_organization_id_payment_method_id_fkey" FOREIGN KEY ("organization_id", "payment_method_id") REFERENCES "payment_methods" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "payments_currency_code_fkey" FOREIGN KEY ("currency_code") REFERENCES "currencies" ("code") ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT "payments_exchange_rate_snapshot_id_fkey" FOREIGN KEY ("exchange_rate_snapshot_id") REFERENCES "exchange_rate_snapshots" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "payments_organization_id_cashier_session_id_fkey" FOREIGN KEY ("organization_id", "cashier_session_id") REFERENCES "cashier_sessions" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "payment_allocations" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "payment_id" TEXT NOT NULL,
    "invoice_id" TEXT NOT NULL,
    "amount_minor" INTEGER NOT NULL,
    "base_amount_minor" INTEGER NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "payment_allocations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "payment_allocations_organization_id_payment_id_fkey" FOREIGN KEY ("organization_id", "payment_id") REFERENCES "payments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "payment_allocations_organization_id_invoice_id_fkey" FOREIGN KEY ("organization_id", "invoice_id") REFERENCES "invoices" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "payment_reversals" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "payment_id" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "requested_by" TEXT NOT NULL,
    "approved_by" TEXT NOT NULL,
    "reversed_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "payment_reversals_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "payment_reversals_organization_id_payment_id_fkey" FOREIGN KEY ("organization_id", "payment_id") REFERENCES "payments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "refunds" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "payment_id" TEXT,
    "invoice_id" TEXT,
    "refund_number" TEXT NOT NULL,
    "amount_minor" INTEGER NOT NULL,
    "currency_code" TEXT NOT NULL,
    "exchange_rate_snapshot_id" TEXT,
    "exchange_rate" TEXT NOT NULL,
    "base_currency_code" TEXT NOT NULL,
    "base_amount_minor" INTEGER NOT NULL,
    "payment_method_id" TEXT,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'REQUESTED',
    "requested_by" TEXT NOT NULL,
    "approved_by" TEXT,
    "approved_at" DATETIME,
    "executed_by" TEXT,
    "executed_at" DATETIME,
    "rejection_reason" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "refunds_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "refunds_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "refunds_organization_id_student_id_fkey" FOREIGN KEY ("organization_id", "student_id") REFERENCES "students" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "refunds_organization_id_payment_id_fkey" FOREIGN KEY ("organization_id", "payment_id") REFERENCES "payments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "refunds_organization_id_invoice_id_fkey" FOREIGN KEY ("organization_id", "invoice_id") REFERENCES "invoices" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "refunds_currency_code_fkey" FOREIGN KEY ("currency_code") REFERENCES "currencies" ("code") ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT "refunds_exchange_rate_snapshot_id_fkey" FOREIGN KEY ("exchange_rate_snapshot_id") REFERENCES "exchange_rate_snapshots" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "refunds_organization_id_payment_method_id_fkey" FOREIGN KEY ("organization_id", "payment_method_id") REFERENCES "payment_methods" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "invoice_adjustments" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "invoice_id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "amount_minor" INTEGER NOT NULL,
    "currency_code" TEXT NOT NULL,
    "exchange_rate_snapshot_id" TEXT,
    "exchange_rate" TEXT NOT NULL,
    "base_currency_code" TEXT NOT NULL,
    "base_amount_minor" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'REQUESTED',
    "requested_by" TEXT NOT NULL,
    "approved_by" TEXT,
    "applied_at" DATETIME,
    "rejection_reason" TEXT,
    "source_discount_id" TEXT,
    "refund_id" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "invoice_adjustments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "invoice_adjustments_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "invoice_adjustments_organization_id_invoice_id_fkey" FOREIGN KEY ("organization_id", "invoice_id") REFERENCES "invoices" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "invoice_adjustments_organization_id_student_id_fkey" FOREIGN KEY ("organization_id", "student_id") REFERENCES "students" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "invoice_adjustments_currency_code_fkey" FOREIGN KEY ("currency_code") REFERENCES "currencies" ("code") ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT "invoice_adjustments_exchange_rate_snapshot_id_fkey" FOREIGN KEY ("exchange_rate_snapshot_id") REFERENCES "exchange_rate_snapshots" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "invoice_adjustments_organization_id_source_discount_id_fkey" FOREIGN KEY ("organization_id", "source_discount_id") REFERENCES "student_discounts" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "invoice_adjustments_organization_id_refund_id_fkey" FOREIGN KEY ("organization_id", "refund_id") REFERENCES "refunds" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "finance_document_events" (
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
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "finance_document_events_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "finance_document_events_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "cashier_sessions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "cashier_id" TEXT NOT NULL,
    "currency_code" TEXT NOT NULL,
    "opening_balance_minor" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "opened_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closed_at" DATETIME,
    "expected_cash_minor" INTEGER,
    "counted_cash_minor" INTEGER,
    "difference_minor" INTEGER,
    "notes" TEXT,
    "reviewed_by" TEXT,
    "reviewed_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "cashier_sessions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "cashier_sessions_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "cashier_sessions_currency_code_fkey" FOREIGN KEY ("currency_code") REFERENCES "currencies" ("code") ON DELETE RESTRICT ON UPDATE RESTRICT
);



-- CreateIndex
CREATE INDEX "finance_configurations_organization_id_default_currency_code_idx" ON "finance_configurations"("organization_id", "default_currency_code");

-- CreateIndex
CREATE UNIQUE INDEX "finance_configurations_organization_id_branch_id_key" ON "finance_configurations"("organization_id", "branch_id");

-- CreateIndex
CREATE UNIQUE INDEX "finance_configurations_organization_id_id_key" ON "finance_configurations"("organization_id", "id");

-- CreateIndex
CREATE INDEX "academic_year_finance_configurations_organization_id_academic_year_id_idx" ON "academic_year_finance_configurations"("organization_id", "academic_year_id");

-- CreateIndex
CREATE UNIQUE INDEX "academic_year_finance_configurations_organization_id_branch_id_academic_year_id_key" ON "academic_year_finance_configurations"("organization_id", "branch_id", "academic_year_id");

-- CreateIndex
CREATE UNIQUE INDEX "academic_year_finance_configurations_organization_id_id_key" ON "academic_year_finance_configurations"("organization_id", "id");

-- CreateIndex
CREATE INDEX "finance_number_sequences_organization_id_branch_id_idx" ON "finance_number_sequences"("organization_id", "branch_id");

-- CreateIndex
CREATE INDEX "fee_categories_organization_id_is_active_idx" ON "fee_categories"("organization_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "fee_categories_organization_id_code_key" ON "fee_categories"("organization_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "fee_categories_organization_id_name_en_key" ON "fee_categories"("organization_id", "name_en");

-- CreateIndex
CREATE UNIQUE INDEX "fee_categories_organization_id_name_ar_key" ON "fee_categories"("organization_id", "name_ar");

-- CreateIndex
CREATE UNIQUE INDEX "fee_categories_organization_id_id_key" ON "fee_categories"("organization_id", "id");

-- CreateIndex
CREATE INDEX "fee_items_organization_id_category_id_is_active_idx" ON "fee_items"("organization_id", "category_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "fee_items_organization_id_code_key" ON "fee_items"("organization_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "fee_items_organization_id_id_key" ON "fee_items"("organization_id", "id");

-- CreateIndex
CREATE INDEX "payment_methods_organization_id_is_active_idx" ON "payment_methods"("organization_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "payment_methods_organization_id_code_key" ON "payment_methods"("organization_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "payment_methods_organization_id_id_key" ON "payment_methods"("organization_id", "id");

-- CreateIndex
CREATE INDEX "fee_structures_organization_id_branch_id_academic_year_id_is_active_idx" ON "fee_structures"("organization_id", "branch_id", "academic_year_id", "is_active");

-- CreateIndex
CREATE INDEX "fee_structures_organization_id_section_id_is_active_idx" ON "fee_structures"("organization_id", "section_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "fee_structures_organization_id_branch_id_academic_year_id_scope_key_fee_item_id_key" ON "fee_structures"("organization_id", "branch_id", "academic_year_id", "scope_key", "fee_item_id");

-- CreateIndex
CREATE UNIQUE INDEX "fee_structures_organization_id_id_key" ON "fee_structures"("organization_id", "id");

-- CreateIndex
CREATE INDEX "fee_structure_installments_organization_id_due_date_idx" ON "fee_structure_installments"("organization_id", "due_date");

-- CreateIndex
CREATE UNIQUE INDEX "fee_structure_installments_fee_structure_id_sequence_key" ON "fee_structure_installments"("fee_structure_id", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "fee_structure_installments_organization_id_id_key" ON "fee_structure_installments"("organization_id", "id");

-- CreateIndex
CREATE INDEX "student_fee_assignments_organization_id_branch_id_status_idx" ON "student_fee_assignments"("organization_id", "branch_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "student_fee_assignments_organization_id_student_id_fee_structure_id_key" ON "student_fee_assignments"("organization_id", "student_id", "fee_structure_id");

-- CreateIndex
CREATE UNIQUE INDEX "student_fee_assignments_organization_id_id_key" ON "student_fee_assignments"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "student_finance_profiles_student_id_key" ON "student_finance_profiles"("student_id");

-- CreateIndex
CREATE INDEX "student_finance_profiles_organization_id_branch_id_category_idx" ON "student_finance_profiles"("organization_id", "branch_id", "category");

-- CreateIndex
CREATE UNIQUE INDEX "student_finance_profiles_organization_id_student_id_key" ON "student_finance_profiles"("organization_id", "student_id");

-- CreateIndex
CREATE UNIQUE INDEX "student_finance_profiles_organization_id_id_key" ON "student_finance_profiles"("organization_id", "id");

-- CreateIndex
CREATE INDEX "student_discounts_organization_id_branch_id_status_idx" ON "student_discounts"("organization_id", "branch_id", "status");

-- CreateIndex
CREATE INDEX "student_discounts_organization_id_student_id_status_idx" ON "student_discounts"("organization_id", "student_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "student_discounts_organization_id_id_key" ON "student_discounts"("organization_id", "id");

-- CreateIndex
CREATE INDEX "exchange_rate_snapshots_organization_id_quote_currency_code_effective_date_idx" ON "exchange_rate_snapshots"("organization_id", "quote_currency_code", "effective_date");

-- CreateIndex
CREATE UNIQUE INDEX "exchange_rate_snapshots_organization_id_id_key" ON "exchange_rate_snapshots"("organization_id", "id");

-- CreateIndex
CREATE INDEX "invoices_organization_id_branch_id_status_due_date_idx" ON "invoices"("organization_id", "branch_id", "status", "due_date");

-- CreateIndex
CREATE INDEX "invoices_organization_id_student_id_status_idx" ON "invoices"("organization_id", "student_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "invoices_organization_id_invoice_number_key" ON "invoices"("organization_id", "invoice_number");

-- CreateIndex
CREATE UNIQUE INDEX "invoices_organization_id_student_id_academic_year_id_billing_period_key_key" ON "invoices"("organization_id", "student_id", "academic_year_id", "billing_period_key");

-- CreateIndex
CREATE UNIQUE INDEX "invoices_organization_id_id_key" ON "invoices"("organization_id", "id");

-- CreateIndex
CREATE INDEX "invoice_lines_organization_id_fee_item_id_idx" ON "invoice_lines"("organization_id", "fee_item_id");

-- CreateIndex
CREATE UNIQUE INDEX "invoice_lines_invoice_id_line_key_key" ON "invoice_lines"("invoice_id", "line_key");

-- CreateIndex
CREATE UNIQUE INDEX "invoice_lines_organization_id_id_key" ON "invoice_lines"("organization_id", "id");

-- CreateIndex
CREATE INDEX "invoice_installments_organization_id_due_date_idx" ON "invoice_installments"("organization_id", "due_date");

-- CreateIndex
CREATE UNIQUE INDEX "invoice_installments_invoice_id_sequence_key" ON "invoice_installments"("invoice_id", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "invoice_installments_organization_id_id_key" ON "invoice_installments"("organization_id", "id");

-- CreateIndex
CREATE INDEX "payments_organization_id_branch_id_payment_date_status_idx" ON "payments"("organization_id", "branch_id", "payment_date", "status");

-- CreateIndex
CREATE INDEX "payments_organization_id_student_id_status_idx" ON "payments"("organization_id", "student_id", "status");

-- CreateIndex
CREATE INDEX "payments_organization_id_cashier_session_id_idx" ON "payments"("organization_id", "cashier_session_id");

-- CreateIndex
CREATE UNIQUE INDEX "payments_organization_id_receipt_number_key" ON "payments"("organization_id", "receipt_number");

-- CreateIndex
CREATE UNIQUE INDEX "payments_organization_id_idempotency_key_key" ON "payments"("organization_id", "idempotency_key");

-- CreateIndex
CREATE UNIQUE INDEX "payments_organization_id_id_key" ON "payments"("organization_id", "id");

-- CreateIndex
CREATE INDEX "payment_allocations_organization_id_invoice_id_idx" ON "payment_allocations"("organization_id", "invoice_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_allocations_payment_id_invoice_id_key" ON "payment_allocations"("payment_id", "invoice_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_allocations_organization_id_id_key" ON "payment_allocations"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_reversals_payment_id_key" ON "payment_reversals"("payment_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_reversals_organization_id_payment_id_key" ON "payment_reversals"("organization_id", "payment_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_reversals_organization_id_id_key" ON "payment_reversals"("organization_id", "id");

-- CreateIndex
CREATE INDEX "refunds_organization_id_branch_id_status_idx" ON "refunds"("organization_id", "branch_id", "status");

-- CreateIndex
CREATE INDEX "refunds_organization_id_student_id_status_idx" ON "refunds"("organization_id", "student_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "refunds_organization_id_refund_number_key" ON "refunds"("organization_id", "refund_number");

-- CreateIndex
CREATE UNIQUE INDEX "refunds_organization_id_id_key" ON "refunds"("organization_id", "id");

-- CreateIndex
CREATE INDEX "invoice_adjustments_organization_id_invoice_id_status_idx" ON "invoice_adjustments"("organization_id", "invoice_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "invoice_adjustments_organization_id_id_key" ON "invoice_adjustments"("organization_id", "id");

-- CreateIndex
CREATE INDEX "finance_document_events_organization_id_entity_type_entity_id_created_at_idx" ON "finance_document_events"("organization_id", "entity_type", "entity_id", "created_at");

-- CreateIndex
CREATE INDEX "finance_document_events_organization_id_branch_id_created_at_idx" ON "finance_document_events"("organization_id", "branch_id", "created_at");

-- CreateIndex
CREATE INDEX "cashier_sessions_organization_id_branch_id_status_idx" ON "cashier_sessions"("organization_id", "branch_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "cashier_sessions_organization_id_id_key" ON "cashier_sessions"("organization_id", "id");
-- ---------------------------------------------------------------------------
-- Task 014 integrity guards. Financial rows are never physically deleted.
-- Amounts are integer minor units; exchange rates are exact decimal text.
-- ---------------------------------------------------------------------------

CREATE TRIGGER "finance_configurations_validate_insert"
BEFORE INSERT ON "finance_configurations"
WHEN NEW."document_padding" < 1 OR NEW."document_padding" > 12
  OR NEW."invoice_prefix" = '' OR NEW."receipt_prefix" = ''
  OR NEW."credit_note_prefix" = '' OR NEW."refund_prefix" = ''
BEGIN SELECT RAISE(ABORT, 'invalid finance configuration'); END;

CREATE TRIGGER "finance_configurations_validate_update"
BEFORE UPDATE ON "finance_configurations"
WHEN NEW."document_padding" < 1 OR NEW."document_padding" > 12
  OR NEW."invoice_prefix" = '' OR NEW."receipt_prefix" = ''
  OR NEW."credit_note_prefix" = '' OR NEW."refund_prefix" = ''
BEGIN SELECT RAISE(ABORT, 'invalid finance configuration'); END;

CREATE TRIGGER "finance_number_sequences_validate_insert"
BEFORE INSERT ON "finance_number_sequences"
WHEN NEW."next_number" < 1 OR NEW."padding" < 1 OR NEW."padding" > 12
BEGIN SELECT RAISE(ABORT, 'invalid finance number sequence'); END;

CREATE TRIGGER "finance_number_sequences_validate_update"
BEFORE UPDATE ON "finance_number_sequences"
WHEN NEW."next_number" < 1 OR NEW."padding" < 1 OR NEW."padding" > 12
BEGIN SELECT RAISE(ABORT, 'invalid finance number sequence'); END;

CREATE TRIGGER "fee_structures_validate_insert"
BEFORE INSERT ON "fee_structures"
WHEN NEW."amount_minor" <= 0 OR NEW."installment_count" < 1
  OR NEW."installment_interval_days" < 1 OR NEW."installment_interval_days" > 365
BEGIN SELECT RAISE(ABORT, 'fee structure amount, installment count, or interval is invalid'); END;

CREATE TRIGGER "fee_structures_validate_update"
BEFORE UPDATE ON "fee_structures"
WHEN NEW."amount_minor" <= 0 OR NEW."installment_count" < 1
  OR NEW."installment_interval_days" < 1 OR NEW."installment_interval_days" > 365
BEGIN SELECT RAISE(ABORT, 'fee structure amount, installment count, or interval is invalid'); END;

CREATE TRIGGER "fee_structure_installments_validate_insert"
BEFORE INSERT ON "fee_structure_installments"
WHEN NEW."amount_minor" < 0
BEGIN SELECT RAISE(ABORT, 'fee installment amount cannot be negative'); END;

CREATE TRIGGER "student_fee_assignments_validate_insert"
BEFORE INSERT ON "student_fee_assignments"
WHEN NEW."custom_amount_minor" IS NOT NULL AND NEW."custom_amount_minor" < 0
BEGIN SELECT RAISE(ABORT, 'student fee override cannot be negative'); END;

CREATE TRIGGER "student_fee_assignments_validate_update"
BEFORE UPDATE ON "student_fee_assignments"
WHEN NEW."custom_amount_minor" IS NOT NULL AND NEW."custom_amount_minor" < 0
BEGIN SELECT RAISE(ABORT, 'student fee override cannot be negative'); END;

CREATE TRIGGER "student_discounts_validate_insert"
BEFORE INSERT ON "student_discounts"
WHEN NEW."type" NOT IN ('FIXED', 'PERCENTAGE')
  OR (NEW."type" = 'FIXED' AND (NEW."amount_minor" IS NULL OR NEW."amount_minor" < 0))
  OR (NEW."type" = 'PERCENTAGE' AND (NEW."basis_points" IS NULL OR NEW."basis_points" < 0 OR NEW."basis_points" > 10000))
  OR NEW."status" NOT IN ('REQUESTED', 'APPROVED', 'REJECTED', 'CANCELLED')
BEGIN SELECT RAISE(ABORT, 'invalid student discount'); END;

CREATE TRIGGER "student_discounts_validate_update"
BEFORE UPDATE ON "student_discounts"
WHEN NEW."type" NOT IN ('FIXED', 'PERCENTAGE')
  OR (NEW."type" = 'FIXED' AND (NEW."amount_minor" IS NULL OR NEW."amount_minor" < 0))
  OR (NEW."type" = 'PERCENTAGE' AND (NEW."basis_points" IS NULL OR NEW."basis_points" < 0 OR NEW."basis_points" > 10000))
  OR NEW."status" NOT IN ('REQUESTED', 'APPROVED', 'REJECTED', 'CANCELLED')
BEGIN SELECT RAISE(ABORT, 'invalid student discount'); END;

CREATE TRIGGER "invoices_validate_insert"
BEFORE INSERT ON "invoices"
WHEN NEW."status" NOT IN ('DRAFT', 'ISSUED', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'CANCELLED')
  OR NEW."subtotal_minor" < 0 OR NEW."discount_minor" < 0 OR NEW."total_minor" < 0
  OR NEW."paid_minor" < 0 OR NEW."balance_minor" < 0
  OR NEW."total_minor" <> NEW."subtotal_minor" - NEW."discount_minor"
  OR NEW."balance_minor" <> NEW."total_minor" - NEW."adjustment_minor" - NEW."paid_minor"
  OR NEW."paid_minor" + NEW."adjustment_minor" > NEW."total_minor"
  OR NEW."base_subtotal_minor" < 0 OR NEW."base_discount_minor" < 0 OR NEW."base_total_minor" < 0
BEGIN SELECT RAISE(ABORT, 'invalid invoice amounts or status'); END;

CREATE TRIGGER "invoices_validate_update"
BEFORE UPDATE ON "invoices"
WHEN NEW."status" NOT IN ('DRAFT', 'ISSUED', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'CANCELLED')
  OR NEW."subtotal_minor" < 0 OR NEW."discount_minor" < 0 OR NEW."total_minor" < 0
  OR NEW."paid_minor" < 0 OR NEW."balance_minor" < 0
  OR NEW."total_minor" <> NEW."subtotal_minor" - NEW."discount_minor"
  OR NEW."balance_minor" <> NEW."total_minor" - NEW."adjustment_minor" - NEW."paid_minor"
  OR NEW."paid_minor" + NEW."adjustment_minor" > NEW."total_minor"
  OR NEW."base_subtotal_minor" < 0 OR NEW."base_discount_minor" < 0 OR NEW."base_total_minor" < 0
BEGIN SELECT RAISE(ABORT, 'invalid invoice amounts or status'); END;

CREATE TRIGGER "invoice_lines_validate_insert"
BEFORE INSERT ON "invoice_lines"
WHEN NEW."quantity" < 1 OR NEW."amount_minor" < 0 OR NEW."discount_minor" < 0
  OR NEW."discount_minor" > NEW."amount_minor"
  OR NEW."net_amount_minor" <> NEW."amount_minor" - NEW."discount_minor"
BEGIN SELECT RAISE(ABORT, 'invalid invoice line amounts'); END;

CREATE TRIGGER "invoice_installments_validate_insert"
BEFORE INSERT ON "invoice_installments"
WHEN NEW."amount_minor" < 0 OR NEW."paid_minor" < 0 OR NEW."paid_minor" > NEW."amount_minor"
BEGIN SELECT RAISE(ABORT, 'invalid invoice installment amounts'); END;

CREATE TRIGGER "invoice_installments_validate_update"
BEFORE UPDATE ON "invoice_installments"
WHEN NEW."amount_minor" < 0 OR NEW."paid_minor" < 0 OR NEW."paid_minor" > NEW."amount_minor"
BEGIN SELECT RAISE(ABORT, 'invalid invoice installment amounts'); END;

CREATE TRIGGER "payments_validate_insert"
BEFORE INSERT ON "payments"
WHEN NEW."amount_minor" <= 0 OR NEW."base_amount_minor" < 0
  OR NEW."unallocated_minor" < 0 OR NEW."unallocated_minor" > NEW."amount_minor"
  OR NEW."status" NOT IN ('CONFIRMED', 'REVERSED')
BEGIN SELECT RAISE(ABORT, 'invalid payment amounts or status'); END;

CREATE TRIGGER "payments_validate_update"
BEFORE UPDATE ON "payments"
WHEN NEW."amount_minor" <= 0 OR NEW."base_amount_minor" < 0
  OR NEW."unallocated_minor" < 0 OR NEW."unallocated_minor" > NEW."amount_minor"
  OR NEW."status" NOT IN ('CONFIRMED', 'REVERSED')
BEGIN SELECT RAISE(ABORT, 'invalid payment amounts or status'); END;

CREATE TRIGGER "payment_allocations_validate_insert"
BEFORE INSERT ON "payment_allocations"
WHEN NEW."amount_minor" <= 0 OR NEW."base_amount_minor" < 0
  OR (SELECT "currency_code" FROM "payments" WHERE "id" = NEW."payment_id")
     <> (SELECT "currency_code" FROM "invoices" WHERE "id" = NEW."invoice_id")
BEGIN SELECT RAISE(ABORT, 'invalid payment allocation or currency mismatch'); END;

CREATE TRIGGER "refunds_validate_insert"
BEFORE INSERT ON "refunds"
WHEN NEW."amount_minor" <= 0 OR NEW."base_amount_minor" < 0
  OR NEW."status" NOT IN ('REQUESTED', 'APPROVED', 'EXECUTED', 'REJECTED', 'CANCELLED')
BEGIN SELECT RAISE(ABORT, 'invalid refund amounts or status'); END;

CREATE TRIGGER "refunds_validate_update"
BEFORE UPDATE ON "refunds"
WHEN NEW."amount_minor" <= 0 OR NEW."base_amount_minor" < 0
  OR NEW."status" NOT IN ('REQUESTED', 'APPROVED', 'EXECUTED', 'REJECTED', 'CANCELLED')
BEGIN SELECT RAISE(ABORT, 'invalid refund amounts or status'); END;

CREATE TRIGGER "invoice_adjustments_validate_insert"
BEFORE INSERT ON "invoice_adjustments"
WHEN NEW."amount_minor" <= 0 OR NEW."base_amount_minor" < 0
  OR NEW."type" NOT IN ('CREDIT_NOTE', 'DEBIT_NOTE', 'DISCOUNT', 'REFUND')
  OR NEW."status" NOT IN ('REQUESTED', 'APPROVED', 'APPLIED', 'REJECTED', 'CANCELLED')
BEGIN SELECT RAISE(ABORT, 'invalid invoice adjustment'); END;

CREATE TRIGGER "invoice_adjustments_validate_update"
BEFORE UPDATE ON "invoice_adjustments"
WHEN NEW."amount_minor" <= 0 OR NEW."base_amount_minor" < 0
  OR NEW."type" NOT IN ('CREDIT_NOTE', 'DEBIT_NOTE', 'DISCOUNT', 'REFUND')
  OR NEW."status" NOT IN ('REQUESTED', 'APPROVED', 'APPLIED', 'REJECTED', 'CANCELLED')
BEGIN SELECT RAISE(ABORT, 'invalid invoice adjustment'); END;

CREATE TRIGGER "exchange_rate_snapshots_validate_insert"
BEFORE INSERT ON "exchange_rate_snapshots"
WHEN NEW."rate" = '' OR NEW."rate" GLOB '*[^0-9.]*'
  OR NEW."rate" LIKE '%.%.%' OR NEW."rate" LIKE '%.' OR NEW."rate" LIKE '.%'
  OR CAST(NEW."rate" AS REAL) <= 0
BEGIN SELECT RAISE(ABORT, 'invalid exchange-rate snapshot'); END;

CREATE TRIGGER "cashier_sessions_validate_insert"
BEFORE INSERT ON "cashier_sessions"
WHEN NEW."status" NOT IN ('OPEN', 'CLOSED', 'REVIEWED')
  OR NEW."opening_balance_minor" < 0
  OR (NEW."counted_cash_minor" IS NOT NULL AND NEW."counted_cash_minor" < 0)
  OR (NEW."expected_cash_minor" IS NOT NULL AND NEW."expected_cash_minor" < 0)
  OR (NEW."counted_cash_minor" IS NOT NULL AND NEW."expected_cash_minor" IS NOT NULL
      AND NEW."difference_minor" <> NEW."counted_cash_minor" - NEW."expected_cash_minor")
BEGIN SELECT RAISE(ABORT, 'invalid cashier session'); END;

CREATE TRIGGER "cashier_sessions_validate_update"
BEFORE UPDATE ON "cashier_sessions"
WHEN NEW."status" NOT IN ('OPEN', 'CLOSED', 'REVIEWED')
  OR NEW."opening_balance_minor" < 0
  OR (NEW."counted_cash_minor" IS NOT NULL AND NEW."counted_cash_minor" < 0)
  OR (NEW."expected_cash_minor" IS NOT NULL AND NEW."expected_cash_minor" < 0)
  OR (NEW."counted_cash_minor" IS NOT NULL AND NEW."expected_cash_minor" IS NOT NULL
      AND NEW."difference_minor" <> NEW."counted_cash_minor" - NEW."expected_cash_minor")
BEGIN SELECT RAISE(ABORT, 'invalid cashier session'); END;

-- Append-only document history.
CREATE TRIGGER "finance_document_events_no_update"
BEFORE UPDATE ON "finance_document_events"
BEGIN SELECT RAISE(ABORT, 'finance document events are append-only'); END;

CREATE TRIGGER "finance_document_events_no_delete"
BEFORE DELETE ON "finance_document_events"
BEGIN SELECT RAISE(ABORT, 'finance document events are append-only'); END;

-- Issued charges, payments, allocations, discounts, refunds and adjustments
-- are retained. Ordinary workflows use reversal or adjustment records.
CREATE TRIGGER "invoices_no_delete"
BEFORE DELETE ON "invoices"
BEGIN SELECT RAISE(ABORT, 'invoices cannot be deleted'); END;

CREATE TRIGGER "invoice_lines_no_update_after_issue"
BEFORE UPDATE ON "invoice_lines"
WHEN (SELECT "status" FROM "invoices" WHERE "id" = OLD."invoice_id") <> 'DRAFT'
BEGIN SELECT RAISE(ABORT, 'issued invoice lines are immutable'); END;

CREATE TRIGGER "invoice_lines_no_delete"
BEFORE DELETE ON "invoice_lines"
BEGIN SELECT RAISE(ABORT, 'invoice lines cannot be deleted'); END;

CREATE TRIGGER "invoices_financial_immutable_after_issue"
BEFORE UPDATE ON "invoices"
WHEN OLD."status" <> 'DRAFT' AND (
  NEW."organization_id" <> OLD."organization_id"
  OR NEW."branch_id" <> OLD."branch_id"
  OR NEW."student_id" <> OLD."student_id"
  OR NEW."academic_year_id" <> OLD."academic_year_id"
  OR NEW."billing_period_key" <> OLD."billing_period_key"
  OR NEW."currency_code" <> OLD."currency_code"
  OR NEW."exchange_rate" <> OLD."exchange_rate"
  OR NEW."base_currency_code" <> OLD."base_currency_code"
  OR NEW."subtotal_minor" <> OLD."subtotal_minor"
  OR NEW."discount_minor" <> OLD."discount_minor"
  OR NEW."total_minor" <> OLD."total_minor"
  OR NEW."base_subtotal_minor" <> OLD."base_subtotal_minor"
  OR NEW."base_discount_minor" <> OLD."base_discount_minor"
  OR NEW."base_total_minor" <> OLD."base_total_minor"
)
BEGIN SELECT RAISE(ABORT, 'issued invoice financial fields are immutable'); END;

CREATE TRIGGER "payments_no_delete"
BEFORE DELETE ON "payments"
BEGIN SELECT RAISE(ABORT, 'payments cannot be deleted'); END;

CREATE TRIGGER "payments_financial_immutable"
BEFORE UPDATE ON "payments"
WHEN OLD."status" = 'CONFIRMED' AND (
  NEW."organization_id" <> OLD."organization_id"
  OR NEW."branch_id" <> OLD."branch_id"
  OR NEW."student_id" <> OLD."student_id"
  OR NEW."payment_date" <> OLD."payment_date"
  OR NEW."payment_method_id" <> OLD."payment_method_id"
  OR NEW."currency_code" <> OLD."currency_code"
  OR NEW."exchange_rate" <> OLD."exchange_rate"
  OR NEW."base_currency_code" <> OLD."base_currency_code"
  OR NEW."amount_minor" <> OLD."amount_minor"
  OR NEW."base_amount_minor" <> OLD."base_amount_minor"
  OR NEW."idempotency_key" <> OLD."idempotency_key"
  OR NEW."cashier_id" <> OLD."cashier_id"
)
BEGIN SELECT RAISE(ABORT, 'confirmed payment financial fields are immutable'); END;

CREATE TRIGGER "payment_allocations_no_update"
BEFORE UPDATE ON "payment_allocations"
BEGIN SELECT RAISE(ABORT, 'payment allocations cannot be changed'); END;

CREATE TRIGGER "payment_allocations_no_delete"
BEFORE DELETE ON "payment_allocations"
BEGIN SELECT RAISE(ABORT, 'payment allocations cannot be deleted'); END;

CREATE TRIGGER "payment_reversals_no_delete"
BEFORE DELETE ON "payment_reversals"
BEGIN SELECT RAISE(ABORT, 'payment reversals cannot be deleted'); END;

CREATE TRIGGER "student_discounts_no_delete"
BEFORE DELETE ON "student_discounts"
BEGIN SELECT RAISE(ABORT, 'student discounts cannot be deleted'); END;

CREATE TRIGGER "student_discounts_financial_immutable"
BEFORE UPDATE ON "student_discounts"
WHEN OLD."status" <> 'REQUESTED' AND (
  NEW."organization_id" <> OLD."organization_id"
  OR NEW."branch_id" <> OLD."branch_id"
  OR NEW."student_id" <> OLD."student_id"
  OR NEW."fee_item_id" IS NOT OLD."fee_item_id"
  OR NEW."invoice_id" IS NOT OLD."invoice_id"
  OR NEW."type" <> OLD."type"
  OR NEW."amount_minor" IS NOT OLD."amount_minor"
  OR NEW."basis_points" IS NOT OLD."basis_points"
)
BEGIN SELECT RAISE(ABORT, 'approved discount financial fields are immutable'); END;

CREATE TRIGGER "refunds_no_delete"
BEFORE DELETE ON "refunds"
BEGIN SELECT RAISE(ABORT, 'refunds cannot be deleted'); END;

CREATE TRIGGER "refunds_no_update_after_execution"
BEFORE UPDATE ON "refunds"
WHEN OLD."status" = 'EXECUTED'
BEGIN SELECT RAISE(ABORT, 'executed refunds are immutable'); END;

CREATE TRIGGER "invoice_adjustments_no_delete"
BEFORE DELETE ON "invoice_adjustments"
BEGIN SELECT RAISE(ABORT, 'invoice adjustments cannot be deleted'); END;

CREATE TRIGGER "invoice_adjustments_no_update_after_application"
BEFORE UPDATE ON "invoice_adjustments"
WHEN OLD."status" = 'APPLIED' AND NEW."status" = 'APPLIED'
BEGIN SELECT RAISE(ABORT, 'applied invoice adjustments are immutable'); END;

CREATE TRIGGER "exchange_rate_snapshots_no_update"
BEFORE UPDATE ON "exchange_rate_snapshots"
BEGIN SELECT RAISE(ABORT, 'exchange-rate snapshots are immutable'); END;

CREATE TRIGGER "exchange_rate_snapshots_no_delete"
BEFORE DELETE ON "exchange_rate_snapshots"
BEGIN SELECT RAISE(ABORT, 'exchange-rate snapshots cannot be deleted'); END;

-- Finance permissions. The administrator role receives all finance permissions.
INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description") VALUES
  ('perm-finance-dashboard-view', 'finance.dashboard.view', 'finance.dashboard', 'view', 'branch', 'View finance dashboard', 'عرض لوحة المالية', 'View branch finance overview and balances.'),
  ('perm-finance-settings-manage', 'finance.settings.manage', 'finance.settings', 'manage', 'branch', 'Manage finance settings', 'إدارة إعدادات المالية', 'Configure currency defaults, numbering, and approval policy.'),
  ('perm-finance-fee-category-manage', 'finance.fee_category.manage', 'finance.fee_category', 'manage', 'organization', 'Manage fee categories', 'إدارة فئات الرسوم', 'Create and edit configurable fee categories.'),
  ('perm-finance-fee-item-manage', 'finance.fee_item.manage', 'finance.fee_item', 'manage', 'organization', 'Manage fee items', 'إدارة بنود الرسوم', 'Create and edit configurable fee items.'),
  ('perm-finance-payment-method-manage', 'finance.payment_method.manage', 'finance.payment_method', 'manage', 'organization', 'Manage payment methods', 'إدارة طرق الدفع', 'Create and edit payment methods.'),
  ('perm-finance-fee-structure-manage', 'finance.fee_structure.manage', 'finance.fee_structure', 'manage', 'branch', 'Manage fee structures', 'إدارة هياكل الرسوم', 'Create and edit branch fee structures and installments.'),
  ('perm-finance-student-assignment-manage', 'finance.student_assignment.manage', 'finance.student_assignment', 'manage', 'branch', 'Manage student fee exceptions', 'إدارة استثناءات رسوم الطلاب', 'Request and approve student-specific fee overrides.'),
  ('perm-finance-invoice-view', 'finance.invoice.view', 'finance.invoice', 'view', 'branch', 'View invoices', 'عرض الفواتير', 'View issued and draft invoices.'),
  ('perm-finance-invoice-generate', 'finance.invoice.generate', 'finance.invoice', 'create', 'branch', 'Generate invoices', 'إنشاء الفواتير', 'Generate individual and batch draft invoices.'),
  ('perm-finance-invoice-issue', 'finance.invoice.issue', 'finance.invoice', 'approve', 'branch', 'Issue invoices', 'إصدار الفواتير', 'Issue draft invoices to students.'),
  ('perm-finance-invoice-cancel', 'finance.invoice.cancel', 'finance.invoice', 'approve', 'branch', 'Cancel invoices', 'إلغاء الفواتير', 'Cancel invoices with a recorded reason.'),
  ('perm-finance-payment-view', 'finance.payment.view', 'finance.payment', 'view', 'branch', 'View payments', 'عرض المدفوعات', 'View payments, receipts, and allocations.'),
  ('perm-finance-payment-create', 'finance.payment.create', 'finance.payment', 'create', 'branch', 'Register payments', 'تسجيل المدفوعات', 'Register and allocate payments and advances.'),
  ('perm-finance-payment-reverse', 'finance.payment.reverse', 'finance.payment', 'approve', 'branch', 'Reverse payments', 'عكس المدفوعات', 'Approve and record payment reversals.'),
  ('perm-finance-discount-view', 'finance.discount.view', 'finance.discount', 'view', 'branch', 'View discounts', 'عرض الخصومات', 'View discounts, scholarships, and exemptions.'),
  ('perm-finance-discount-request', 'finance.discount.request', 'finance.discount', 'create', 'branch', 'Request discounts', 'طلب الخصومات', 'Request student discounts and exemptions.'),
  ('perm-finance-discount-approve', 'finance.discount.approve', 'finance.discount', 'approve', 'branch', 'Approve discounts', 'اعتماد الخصومات', 'Approve or reject discount requests.'),
  ('perm-finance-refund-view', 'finance.refund.view', 'finance.refund', 'view', 'branch', 'View refunds', 'عرض المبالغ المستردة', 'View refund requests and execution records.'),
  ('perm-finance-refund-request', 'finance.refund.request', 'finance.refund', 'create', 'branch', 'Request refunds', 'طلب استرداد المبالغ', 'Request a refund without claiming it was paid.'),
  ('perm-finance-refund-approve', 'finance.refund.approve', 'finance.refund', 'approve', 'branch', 'Approve refunds', 'اعتماد المبالغ المستردة', 'Approve or reject refund requests.'),
  ('perm-finance-refund-execute', 'finance.refund.execute', 'finance.refund', 'approve', 'branch', 'Execute refunds', 'تنفيذ المبالغ المستردة', 'Record actual refund execution.'),
  ('perm-finance-adjustment-view', 'finance.adjustment.view', 'finance.adjustment', 'view', 'branch', 'View adjustments', 'عرض التسويات المالية', 'View credit notes and invoice adjustments.'),
  ('perm-finance-adjustment-request', 'finance.adjustment.request', 'finance.adjustment', 'create', 'branch', 'Request adjustments', 'طلب التسويات المالية', 'Request credit notes and invoice adjustments.'),
  ('perm-finance-adjustment-approve', 'finance.adjustment.approve', 'finance.adjustment', 'approve', 'branch', 'Approve adjustments', 'اعتماد التسويات المالية', 'Approve and apply invoice adjustments.'),
  ('perm-finance-cashier-manage', 'finance.cashier.manage', 'finance.cashier', 'manage', 'branch', 'Manage cashier sessions', 'إدارة جلسات الصندوق', 'Open, close, and review cashier sessions.'),
  ('perm-finance-report-view', 'finance.report.view', 'finance.report', 'view', 'branch', 'View finance reports', 'عرض التقارير المالية', 'View financial reports and account statements.'),
  ('perm-finance-report-export', 'finance.report.export', 'finance.report', 'export', 'branch', 'Export finance reports', 'تصدير التقارير المالية', 'Export financial reports to CSV.'),
  ('perm-finance-account-view', 'finance.account.view', 'finance.account', 'view', 'branch', 'View student financial accounts', 'عرض الحسابات المالية للطلاب', 'View a student financial account and history.'),
  ('perm-finance-portal-view', 'finance.portal.view', 'finance.portal', 'view', 'branch', 'View linked student finance', 'عرض مالية الطلاب المرتبطين', 'Read-only finance access for explicitly linked guardians and students.'),
  ('perm-finance-exchange-rate-manage', 'finance.exchange_rate.manage', 'finance.exchange_rate', 'manage', 'organization', 'Manage exchange rates', 'إدارة أسعار الصرف', 'Configure historical exchange rates used for snapshots.');

INSERT OR IGNORE INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
CROSS JOIN "permissions" p
WHERE r."code" = 'ADMIN'
  AND p."code" LIKE 'finance.%';
