-- CreateTable
CREATE TABLE "procurement_settings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "currency_code" TEXT NOT NULL,
    "valuation_method" TEXT NOT NULL DEFAULT 'WEIGHTED_AVERAGE',
    "requisition_prefix" TEXT NOT NULL DEFAULT 'REQ',
    "quotation_prefix" TEXT NOT NULL DEFAULT 'QUO',
    "purchase_order_prefix" TEXT NOT NULL DEFAULT 'PO',
    "receipt_prefix" TEXT NOT NULL DEFAULT 'GRN',
    "issue_prefix" TEXT NOT NULL DEFAULT 'ISS',
    "transfer_prefix" TEXT NOT NULL DEFAULT 'TRF',
    "adjustment_prefix" TEXT NOT NULL DEFAULT 'ADJ',
    "stock_count_prefix" TEXT NOT NULL DEFAULT 'CNT',
    "asset_prefix" TEXT NOT NULL DEFAULT 'AST',
    "require_separate_approver" BOOLEAN NOT NULL DEFAULT true,
    "allow_partial_receipts" BOOLEAN NOT NULL DEFAULT true,
    "allow_excess_receipts" BOOLEAN NOT NULL DEFAULT false,
    "allow_negative_stock" BOOLEAN NOT NULL DEFAULT false,
    "max_requisition_value_minor" INTEGER,
    "max_purchase_order_value_minor" INTEGER,
    "notes" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "procurement_settings_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "procurement_settings_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "suppliers" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "contact_person" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "address" TEXT,
    "tax_number" TEXT,
    "registration_number" TEXT,
    "category" TEXT,
    "payment_terms" TEXT,
    "notes" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "suppliers_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "suppliers_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "inventory_categories" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "parent_id" TEXT,
    "item_type" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "inventory_categories_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "inventory_categories_organization_id_parent_id_fkey" FOREIGN KEY ("organization_id", "parent_id") REFERENCES "inventory_categories" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "inventory_units" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "inventory_units_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "inventory_items" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "category_id" TEXT NOT NULL,
    "unit_id" TEXT NOT NULL,
    "description" TEXT,
    "manufacturer" TEXT,
    "model" TEXT,
    "barcode" TEXT,
    "tracking_type" TEXT NOT NULL DEFAULT 'CONSUMABLE',
    "reorder_level" INTEGER NOT NULL DEFAULT 0,
    "maximum_level" INTEGER,
    "reorder_quantity" INTEGER NOT NULL DEFAULT 0,
    "default_unit_cost_minor" INTEGER NOT NULL DEFAULT 0,
    "currency_code" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "inventory_items_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "inventory_items_organization_id_category_id_fkey" FOREIGN KEY ("organization_id", "category_id") REFERENCES "inventory_categories" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "inventory_items_organization_id_unit_id_fkey" FOREIGN KEY ("organization_id", "unit_id") REFERENCES "inventory_units" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "warehouses" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "location" TEXT,
    "responsible_employee_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "notes" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "warehouses_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "warehouses_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "warehouses_organization_id_responsible_employee_id_fkey" FOREIGN KEY ("organization_id", "responsible_employee_id") REFERENCES "hr_employees" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "warehouse_locations" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "warehouse_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "warehouse_locations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "warehouse_locations_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "warehouse_locations_organization_id_warehouse_id_fkey" FOREIGN KEY ("organization_id", "warehouse_id") REFERENCES "warehouses" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "inventory_stocks" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "warehouse_id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "quantity_on_hand" INTEGER NOT NULL DEFAULT 0,
    "quantity_reserved" INTEGER NOT NULL DEFAULT 0,
    "total_value_minor" INTEGER NOT NULL DEFAULT 0,
    "average_cost_minor" INTEGER NOT NULL DEFAULT 0,
    "last_movement_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "inventory_stocks_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "inventory_stocks_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "inventory_stocks_organization_id_warehouse_id_fkey" FOREIGN KEY ("organization_id", "warehouse_id") REFERENCES "warehouses" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "inventory_stocks_organization_id_item_id_fkey" FOREIGN KEY ("organization_id", "item_id") REFERENCES "inventory_items" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "inventory_movements" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "movement_type" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "direction" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "source_warehouse_id" TEXT,
    "destination_warehouse_id" TEXT,
    "location_id" TEXT,
    "unit_cost_minor" INTEGER,
    "total_cost_minor" INTEGER,
    "currency_code" TEXT,
    "exchange_rate" TEXT,
    "movement_date" DATETIME NOT NULL,
    "reason" TEXT,
    "status" TEXT NOT NULL DEFAULT 'POSTED',
    "related_type" TEXT,
    "related_id" TEXT,
    "reversal_of_id" TEXT,
    "created_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "inventory_movements_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "inventory_movements_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "inventory_movements_organization_id_item_id_fkey" FOREIGN KEY ("organization_id", "item_id") REFERENCES "inventory_items" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "inventory_movements_organization_id_source_warehouse_id_fkey" FOREIGN KEY ("organization_id", "source_warehouse_id") REFERENCES "warehouses" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "inventory_movements_organization_id_destination_warehouse_id_fkey" FOREIGN KEY ("organization_id", "destination_warehouse_id") REFERENCES "warehouses" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "inventory_movements_organization_id_location_id_fkey" FOREIGN KEY ("organization_id", "location_id") REFERENCES "warehouse_locations" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "purchase_requisitions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "request_number" TEXT NOT NULL,
    "department_id" TEXT,
    "requesting_employee_id" TEXT NOT NULL,
    "request_date" DATETIME NOT NULL,
    "required_date" DATETIME,
    "justification" TEXT,
    "priority" TEXT NOT NULL DEFAULT 'NORMAL',
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "currency_code" TEXT NOT NULL,
    "estimated_total_minor" INTEGER NOT NULL DEFAULT 0,
    "approved_by" TEXT,
    "approved_at" DATETIME,
    "rejection_reason" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "purchase_requisitions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "purchase_requisitions_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "purchase_requisitions_organization_id_department_id_fkey" FOREIGN KEY ("organization_id", "department_id") REFERENCES "hr_departments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "purchase_requisitions_organization_id_requesting_employee_id_fkey" FOREIGN KEY ("organization_id", "requesting_employee_id") REFERENCES "hr_employees" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "purchase_requisition_lines" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "requisition_id" TEXT NOT NULL,
    "item_id" TEXT,
    "description" TEXT,
    "quantity" INTEGER NOT NULL,
    "estimated_unit_price_minor" INTEGER,
    "line_total_minor" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "purchase_requisition_lines_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "purchase_requisition_lines_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "purchase_requisition_lines_organization_id_requisition_id_fkey" FOREIGN KEY ("organization_id", "requisition_id") REFERENCES "purchase_requisitions" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "purchase_requisition_lines_organization_id_item_id_fkey" FOREIGN KEY ("organization_id", "item_id") REFERENCES "inventory_items" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "supplier_quotations" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "requisition_id" TEXT,
    "supplier_id" TEXT NOT NULL,
    "quotation_reference" TEXT NOT NULL,
    "quotation_date" DATETIME NOT NULL,
    "valid_until" DATETIME,
    "currency_code" TEXT NOT NULL,
    "delivery_days" INTEGER,
    "paymentTerms" TEXT,
    "additional_cost_minor" INTEGER NOT NULL DEFAULT 0,
    "total_minor" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'RECEIVED',
    "selection_reason" TEXT,
    "selected_by" TEXT,
    "selected_at" DATETIME,
    "notes" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "supplier_quotations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "supplier_quotations_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "supplier_quotations_organization_id_requisition_id_fkey" FOREIGN KEY ("organization_id", "requisition_id") REFERENCES "purchase_requisitions" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "supplier_quotations_organization_id_supplier_id_fkey" FOREIGN KEY ("organization_id", "supplier_id") REFERENCES "suppliers" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "supplier_quotation_lines" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "quotation_id" TEXT NOT NULL,
    "item_id" TEXT,
    "description" TEXT,
    "quantity" INTEGER NOT NULL,
    "unit_price_minor" INTEGER NOT NULL,
    "line_total_minor" INTEGER NOT NULL,
    "notes" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "supplier_quotation_lines_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "supplier_quotation_lines_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "supplier_quotation_lines_organization_id_quotation_id_fkey" FOREIGN KEY ("organization_id", "quotation_id") REFERENCES "supplier_quotations" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "supplier_quotation_lines_organization_id_item_id_fkey" FOREIGN KEY ("organization_id", "item_id") REFERENCES "inventory_items" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "purchase_orders" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "po_number" TEXT NOT NULL,
    "requisition_id" TEXT,
    "quotation_id" TEXT,
    "supplier_id" TEXT NOT NULL,
    "order_date" DATETIME NOT NULL,
    "expected_date" DATETIME,
    "currency_code" TEXT NOT NULL,
    "subtotal_minor" INTEGER NOT NULL DEFAULT 0,
    "discount_minor" INTEGER NOT NULL DEFAULT 0,
    "additional_cost_minor" INTEGER NOT NULL DEFAULT 0,
    "total_minor" INTEGER NOT NULL DEFAULT 0,
    "payment_terms" TEXT,
    "delivery_address" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "approved_by" TEXT,
    "approved_at" DATETIME,
    "sent_at" DATETIME,
    "closed_at" DATETIME,
    "cancellation_reason" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "purchase_orders_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "purchase_orders_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "purchase_orders_organization_id_requisition_id_fkey" FOREIGN KEY ("organization_id", "requisition_id") REFERENCES "purchase_requisitions" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "purchase_orders_organization_id_supplier_id_fkey" FOREIGN KEY ("organization_id", "supplier_id") REFERENCES "suppliers" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "purchase_order_lines" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "purchase_order_id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "description" TEXT,
    "ordered_quantity" INTEGER NOT NULL,
    "unit_price_minor" INTEGER NOT NULL,
    "discount_minor" INTEGER NOT NULL DEFAULT 0,
    "line_total_minor" INTEGER NOT NULL,
    "received_quantity" INTEGER NOT NULL DEFAULT 0,
    "rejected_quantity" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "purchase_order_lines_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "purchase_order_lines_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "purchase_order_lines_organization_id_purchase_order_id_fkey" FOREIGN KEY ("organization_id", "purchase_order_id") REFERENCES "purchase_orders" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "purchase_order_lines_organization_id_item_id_fkey" FOREIGN KEY ("organization_id", "item_id") REFERENCES "inventory_items" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "goods_receipts" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "receipt_number" TEXT NOT NULL,
    "purchase_order_id" TEXT NOT NULL,
    "warehouse_id" TEXT NOT NULL,
    "received_date" DATETIME NOT NULL,
    "received_by" TEXT NOT NULL,
    "inspected_by" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "notes" TEXT,
    "posted_at" DATETIME,
    "posted_by" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "goods_receipts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "goods_receipts_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "goods_receipts_organization_id_purchase_order_id_fkey" FOREIGN KEY ("organization_id", "purchase_order_id") REFERENCES "purchase_orders" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "goods_receipts_organization_id_warehouse_id_fkey" FOREIGN KEY ("organization_id", "warehouse_id") REFERENCES "warehouses" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "goods_receipt_lines" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "receipt_id" TEXT NOT NULL,
    "purchase_order_line_id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "ordered_quantity" INTEGER NOT NULL,
    "received_quantity" INTEGER NOT NULL,
    "accepted_quantity" INTEGER NOT NULL,
    "rejected_quantity" INTEGER NOT NULL DEFAULT 0,
    "damaged_quantity" INTEGER NOT NULL DEFAULT 0,
    "unit_cost_minor" INTEGER NOT NULL,
    "line_total_minor" INTEGER NOT NULL DEFAULT 0,
    "batch_number" TEXT,
    "serial_number" TEXT,
    "inspection_notes" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "goods_receipt_lines_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "goods_receipt_lines_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "goods_receipt_lines_organization_id_receipt_id_fkey" FOREIGN KEY ("organization_id", "receipt_id") REFERENCES "goods_receipts" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "goods_receipt_lines_organization_id_purchase_order_line_id_fkey" FOREIGN KEY ("organization_id", "purchase_order_line_id") REFERENCES "purchase_order_lines" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "goods_receipt_lines_organization_id_item_id_fkey" FOREIGN KEY ("organization_id", "item_id") REFERENCES "inventory_items" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "stock_issues" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "issue_number" TEXT NOT NULL,
    "warehouse_id" TEXT NOT NULL,
    "department_id" TEXT,
    "requesting_employee_id" TEXT NOT NULL,
    "purpose" TEXT,
    "required_date" DATETIME,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "approved_by" TEXT,
    "approved_at" DATETIME,
    "issued_by" TEXT,
    "issued_at" DATETIME,
    "receiving_employee_id" TEXT,
    "acknowledged_at" DATETIME,
    "rejection_reason" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "stock_issues_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "stock_issues_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "stock_issues_organization_id_warehouse_id_fkey" FOREIGN KEY ("organization_id", "warehouse_id") REFERENCES "warehouses" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "stock_issues_organization_id_department_id_fkey" FOREIGN KEY ("organization_id", "department_id") REFERENCES "hr_departments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "stock_issues_organization_id_requesting_employee_id_fkey" FOREIGN KEY ("organization_id", "requesting_employee_id") REFERENCES "hr_employees" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "stock_issues_organization_id_receiving_employee_id_fkey" FOREIGN KEY ("organization_id", "receiving_employee_id") REFERENCES "hr_employees" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "stock_issue_lines" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "issue_id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "requested_quantity" INTEGER NOT NULL,
    "approved_quantity" INTEGER NOT NULL DEFAULT 0,
    "issued_quantity" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "stock_issue_lines_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "stock_issue_lines_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "stock_issue_lines_organization_id_issue_id_fkey" FOREIGN KEY ("organization_id", "issue_id") REFERENCES "stock_issues" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "stock_issue_lines_organization_id_item_id_fkey" FOREIGN KEY ("organization_id", "item_id") REFERENCES "inventory_items" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "stock_transfers" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "transfer_number" TEXT NOT NULL,
    "from_warehouse_id" TEXT NOT NULL,
    "to_warehouse_id" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "requested_by" TEXT NOT NULL,
    "approved_by" TEXT,
    "approved_at" DATETIME,
    "dispatched_by" TEXT,
    "dispatched_at" DATETIME,
    "received_by" TEXT,
    "received_at" DATETIME,
    "reason" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "stock_transfers_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "stock_transfers_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "stock_transfers_organization_id_from_warehouse_id_fkey" FOREIGN KEY ("organization_id", "from_warehouse_id") REFERENCES "warehouses" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "stock_transfers_organization_id_to_warehouse_id_fkey" FOREIGN KEY ("organization_id", "to_warehouse_id") REFERENCES "warehouses" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "stock_transfer_lines" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "transfer_id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "dispatched_quantity" INTEGER NOT NULL DEFAULT 0,
    "received_quantity" INTEGER NOT NULL DEFAULT 0,
    "discrepancy_quantity" INTEGER NOT NULL DEFAULT 0,
    "unit_cost_minor" INTEGER,
    "notes" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "stock_transfer_lines_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "stock_transfer_lines_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "stock_transfer_lines_organization_id_transfer_id_fkey" FOREIGN KEY ("organization_id", "transfer_id") REFERENCES "stock_transfers" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "stock_transfer_lines_organization_id_item_id_fkey" FOREIGN KEY ("organization_id", "item_id") REFERENCES "inventory_items" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "stock_adjustments" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "adjustment_number" TEXT NOT NULL,
    "warehouse_id" TEXT NOT NULL,
    "adjustment_type" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "approved_by" TEXT,
    "approved_at" DATETIME,
    "posted_by" TEXT,
    "posted_at" DATETIME,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "stock_adjustments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "stock_adjustments_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "stock_adjustments_organization_id_warehouse_id_fkey" FOREIGN KEY ("organization_id", "warehouse_id") REFERENCES "warehouses" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "stock_adjustment_lines" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "adjustment_id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_cost_minor" INTEGER,
    "reason" TEXT,
    "notes" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "stock_adjustment_lines_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "stock_adjustment_lines_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "stock_adjustment_lines_organization_id_adjustment_id_fkey" FOREIGN KEY ("organization_id", "adjustment_id") REFERENCES "stock_adjustments" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "stock_adjustment_lines_organization_id_item_id_fkey" FOREIGN KEY ("organization_id", "item_id") REFERENCES "inventory_items" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "stock_count_sessions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "count_number" TEXT NOT NULL,
    "warehouse_id" TEXT NOT NULL,
    "count_date" DATETIME NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "counted_by" TEXT,
    "reviewed_by" TEXT,
    "approved_by" TEXT,
    "approved_at" DATETIME,
    "posted_at" DATETIME,
    "notes" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "stock_count_sessions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "stock_count_sessions_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "stock_count_sessions_organization_id_warehouse_id_fkey" FOREIGN KEY ("organization_id", "warehouse_id") REFERENCES "warehouses" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "stock_count_lines" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "expected_quantity" INTEGER NOT NULL,
    "counted_quantity" INTEGER,
    "variance_quantity" INTEGER,
    "discrepancy_reason" TEXT,
    "reviewed" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "stock_count_lines_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "stock_count_lines_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "stock_count_lines_organization_id_session_id_fkey" FOREIGN KEY ("organization_id", "session_id") REFERENCES "stock_count_sessions" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "stock_count_lines_organization_id_item_id_fkey" FOREIGN KEY ("organization_id", "item_id") REFERENCES "inventory_items" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "fixed_asset_categories" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "fixed_asset_categories_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "fixed_assets" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "asset_number" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "category_id" TEXT NOT NULL,
    "manufacturer" TEXT,
    "model" TEXT,
    "serial_number" TEXT,
    "acquisition_date" DATETIME NOT NULL,
    "acquisition_cost_minor" INTEGER NOT NULL,
    "currency_code" TEXT NOT NULL,
    "supplier_id" TEXT,
    "purchase_order_id" TEXT,
    "warehouse_id" TEXT,
    "location" TEXT,
    "department_id" TEXT,
    "custodian_employee_id" TEXT,
    "condition" TEXT NOT NULL DEFAULT 'GOOD',
    "operational_status" TEXT NOT NULL DEFAULT 'IN_USE',
    "warranty_start" DATETIME,
    "warranty_end" DATETIME,
    "notes" TEXT,
    "vehicle_id" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "fixed_assets_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "fixed_assets_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "fixed_assets_organization_id_category_id_fkey" FOREIGN KEY ("organization_id", "category_id") REFERENCES "fixed_asset_categories" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "fixed_assets_organization_id_supplier_id_fkey" FOREIGN KEY ("organization_id", "supplier_id") REFERENCES "suppliers" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "fixed_assets_organization_id_purchase_order_id_fkey" FOREIGN KEY ("organization_id", "purchase_order_id") REFERENCES "purchase_orders" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "fixed_assets_organization_id_warehouse_id_fkey" FOREIGN KEY ("organization_id", "warehouse_id") REFERENCES "warehouses" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "fixed_assets_organization_id_department_id_fkey" FOREIGN KEY ("organization_id", "department_id") REFERENCES "hr_departments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "fixed_assets_organization_id_custodian_employee_id_fkey" FOREIGN KEY ("organization_id", "custodian_employee_id") REFERENCES "hr_employees" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "fixed_assets_organization_id_vehicle_id_fkey" FOREIGN KEY ("organization_id", "vehicle_id") REFERENCES "transportation_vehicles" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "fixed_asset_assignments" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "asset_id" TEXT NOT NULL,
    "assignment_type" TEXT NOT NULL,
    "previous_custodian_id" TEXT,
    "new_custodian_id" TEXT,
    "previous_location" TEXT,
    "new_location" TEXT,
    "previous_department_id" TEXT,
    "new_department_id" TEXT,
    "effective_date" DATETIME NOT NULL,
    "reason" TEXT,
    "approved_by" TEXT,
    "approved_at" DATETIME,
    "acknowledged_by" TEXT,
    "acknowledged_at" DATETIME,
    "created_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "fixed_asset_assignments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "fixed_asset_assignments_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "fixed_asset_assignments_organization_id_asset_id_fkey" FOREIGN KEY ("organization_id", "asset_id") REFERENCES "fixed_assets" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "fixed_asset_assignments_organization_id_previous_custodian_id_fkey" FOREIGN KEY ("organization_id", "previous_custodian_id") REFERENCES "hr_employees" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "fixed_asset_assignments_organization_id_new_custodian_id_fkey" FOREIGN KEY ("organization_id", "new_custodian_id") REFERENCES "hr_employees" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "fixed_asset_assignments_organization_id_previous_department_id_fkey" FOREIGN KEY ("organization_id", "previous_department_id") REFERENCES "hr_departments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "fixed_asset_assignments_organization_id_new_department_id_fkey" FOREIGN KEY ("organization_id", "new_department_id") REFERENCES "hr_departments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "fixed_asset_maintenance" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "asset_id" TEXT NOT NULL,
    "maintenance_type" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'REQUESTED',
    "request_date" DATETIME NOT NULL,
    "work_performed" TEXT,
    "service_provider" TEXT,
    "cost_minor" INTEGER,
    "currency_code" TEXT,
    "start_date" DATETIME,
    "completion_date" DATETIME,
    "next_service_date" DATETIME,
    "warranty_claim" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "fixed_asset_maintenance_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "fixed_asset_maintenance_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "fixed_asset_maintenance_organization_id_asset_id_fkey" FOREIGN KEY ("organization_id", "asset_id") REFERENCES "fixed_assets" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "fixed_asset_audit_sessions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "audit_number" TEXT NOT NULL,
    "audit_date" DATETIME NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "notes" TEXT,
    "created_by" TEXT NOT NULL,
    "approved_by" TEXT,
    "approved_at" DATETIME,
    "posted_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "fixed_asset_audit_sessions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "fixed_asset_audit_sessions_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "fixed_asset_audit_lines" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "asset_id" TEXT NOT NULL,
    "expected_status" TEXT,
    "expected_location" TEXT,
    "actual_status" TEXT,
    "actual_location" TEXT,
    "present" BOOLEAN,
    "variance" TEXT,
    "notes" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "fixed_asset_audit_lines_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "fixed_asset_audit_lines_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "fixed_asset_audit_lines_organization_id_session_id_fkey" FOREIGN KEY ("organization_id", "session_id") REFERENCES "fixed_asset_audit_sessions" ("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "fixed_asset_audit_lines_organization_id_asset_id_fkey" FOREIGN KEY ("organization_id", "asset_id") REFERENCES "fixed_assets" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "fixed_asset_disposals" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "asset_id" TEXT NOT NULL,
    "disposal_number" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "disposal_date" DATETIME NOT NULL,
    "disposal_method" TEXT NOT NULL,
    "proceeds_minor" INTEGER,
    "currency_code" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING_APPROVAL',
    "approved_by" TEXT,
    "approved_at" DATETIME,
    "notes" TEXT,
    "created_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "fixed_asset_disposals_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "fixed_asset_disposals_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "fixed_asset_disposals_organization_id_asset_id_fkey" FOREIGN KEY ("organization_id", "asset_id") REFERENCES "fixed_assets" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "procurement_events" (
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
    CONSTRAINT "procurement_events_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "procurement_events_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "procurement_documents" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "attachment_id" TEXT NOT NULL,
    "document_type" TEXT NOT NULL,
    "notes" TEXT,
    "uploaded_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "procurement_documents_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "procurement_documents_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "procurement_documents_organization_id_attachment_id_fkey" FOREIGN KEY ("organization_id", "attachment_id") REFERENCES "attachments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "procurement_settings_organization_id_branch_id_key" ON "procurement_settings"("organization_id", "branch_id");

-- CreateIndex
CREATE UNIQUE INDEX "procurement_settings_organization_id_id_key" ON "procurement_settings"("organization_id", "id");

-- CreateIndex
CREATE INDEX "suppliers_organization_id_branch_id_is_active_idx" ON "suppliers"("organization_id", "branch_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "suppliers_organization_id_code_key" ON "suppliers"("organization_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "suppliers_organization_id_id_key" ON "suppliers"("organization_id", "id");

-- CreateIndex
CREATE INDEX "inventory_categories_organization_id_parent_id_is_active_idx" ON "inventory_categories"("organization_id", "parent_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "inventory_categories_organization_id_code_key" ON "inventory_categories"("organization_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "inventory_categories_organization_id_id_key" ON "inventory_categories"("organization_id", "id");

-- CreateIndex
CREATE INDEX "inventory_units_organization_id_is_active_idx" ON "inventory_units"("organization_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "inventory_units_organization_id_code_key" ON "inventory_units"("organization_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "inventory_units_organization_id_id_key" ON "inventory_units"("organization_id", "id");

-- CreateIndex
CREATE INDEX "inventory_items_organization_id_category_id_is_active_idx" ON "inventory_items"("organization_id", "category_id", "is_active");

-- CreateIndex
CREATE INDEX "inventory_items_organization_id_name_en_idx" ON "inventory_items"("organization_id", "name_en");

-- CreateIndex
CREATE UNIQUE INDEX "inventory_items_organization_id_code_key" ON "inventory_items"("organization_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "inventory_items_organization_id_barcode_key" ON "inventory_items"("organization_id", "barcode");

-- CreateIndex
CREATE UNIQUE INDEX "inventory_items_organization_id_id_key" ON "inventory_items"("organization_id", "id");

-- CreateIndex
CREATE INDEX "warehouses_organization_id_branch_id_status_idx" ON "warehouses"("organization_id", "branch_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "warehouses_organization_id_branch_id_code_key" ON "warehouses"("organization_id", "branch_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "warehouses_organization_id_id_key" ON "warehouses"("organization_id", "id");

-- CreateIndex
CREATE INDEX "warehouse_locations_organization_id_warehouse_id_is_active_idx" ON "warehouse_locations"("organization_id", "warehouse_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "warehouse_locations_organization_id_warehouse_id_code_key" ON "warehouse_locations"("organization_id", "warehouse_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "warehouse_locations_organization_id_id_key" ON "warehouse_locations"("organization_id", "id");

-- CreateIndex
CREATE INDEX "inventory_stocks_organization_id_branch_id_item_id_idx" ON "inventory_stocks"("organization_id", "branch_id", "item_id");

-- CreateIndex
CREATE INDEX "inventory_stocks_organization_id_warehouse_id_idx" ON "inventory_stocks"("organization_id", "warehouse_id");

-- CreateIndex
CREATE UNIQUE INDEX "inventory_stocks_organization_id_warehouse_id_item_id_key" ON "inventory_stocks"("organization_id", "warehouse_id", "item_id");

-- CreateIndex
CREATE UNIQUE INDEX "inventory_stocks_organization_id_id_key" ON "inventory_stocks"("organization_id", "id");

-- CreateIndex
CREATE INDEX "inventory_movements_organization_id_branch_id_movement_date_idx" ON "inventory_movements"("organization_id", "branch_id", "movement_date");

-- CreateIndex
CREATE INDEX "inventory_movements_organization_id_item_id_movement_date_idx" ON "inventory_movements"("organization_id", "item_id", "movement_date");

-- CreateIndex
CREATE INDEX "inventory_movements_organization_id_source_warehouse_id_movement_date_idx" ON "inventory_movements"("organization_id", "source_warehouse_id", "movement_date");

-- CreateIndex
CREATE INDEX "inventory_movements_organization_id_destination_warehouse_id_movement_date_idx" ON "inventory_movements"("organization_id", "destination_warehouse_id", "movement_date");

-- CreateIndex
CREATE UNIQUE INDEX "inventory_movements_organization_id_reference_key" ON "inventory_movements"("organization_id", "reference");

-- CreateIndex
CREATE UNIQUE INDEX "inventory_movements_organization_id_id_key" ON "inventory_movements"("organization_id", "id");

-- CreateIndex
CREATE INDEX "purchase_requisitions_organization_id_branch_id_status_request_date_idx" ON "purchase_requisitions"("organization_id", "branch_id", "status", "request_date");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_requisitions_organization_id_request_number_key" ON "purchase_requisitions"("organization_id", "request_number");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_requisitions_organization_id_id_key" ON "purchase_requisitions"("organization_id", "id");

-- CreateIndex
CREATE INDEX "purchase_requisition_lines_organization_id_requisition_id_sort_order_idx" ON "purchase_requisition_lines"("organization_id", "requisition_id", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_requisition_lines_organization_id_id_key" ON "purchase_requisition_lines"("organization_id", "id");

-- CreateIndex
CREATE INDEX "supplier_quotations_organization_id_branch_id_supplier_id_quotation_date_idx" ON "supplier_quotations"("organization_id", "branch_id", "supplier_id", "quotation_date");

-- CreateIndex
CREATE INDEX "supplier_quotations_organization_id_requisition_id_idx" ON "supplier_quotations"("organization_id", "requisition_id");

-- CreateIndex
CREATE UNIQUE INDEX "supplier_quotations_organization_id_quotation_reference_key" ON "supplier_quotations"("organization_id", "quotation_reference");

-- CreateIndex
CREATE UNIQUE INDEX "supplier_quotations_organization_id_id_key" ON "supplier_quotations"("organization_id", "id");

-- CreateIndex
CREATE INDEX "supplier_quotation_lines_organization_id_quotation_id_idx" ON "supplier_quotation_lines"("organization_id", "quotation_id");

-- CreateIndex
CREATE UNIQUE INDEX "supplier_quotation_lines_organization_id_id_key" ON "supplier_quotation_lines"("organization_id", "id");

-- CreateIndex
CREATE INDEX "purchase_orders_organization_id_branch_id_status_order_date_idx" ON "purchase_orders"("organization_id", "branch_id", "status", "order_date");

-- CreateIndex
CREATE INDEX "purchase_orders_organization_id_supplier_id_order_date_idx" ON "purchase_orders"("organization_id", "supplier_id", "order_date");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_orders_organization_id_po_number_key" ON "purchase_orders"("organization_id", "po_number");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_orders_organization_id_requisition_id_key" ON "purchase_orders"("organization_id", "requisition_id");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_orders_organization_id_id_key" ON "purchase_orders"("organization_id", "id");

-- CreateIndex
CREATE INDEX "purchase_order_lines_organization_id_purchase_order_id_idx" ON "purchase_order_lines"("organization_id", "purchase_order_id");

-- CreateIndex
CREATE INDEX "purchase_order_lines_organization_id_item_id_idx" ON "purchase_order_lines"("organization_id", "item_id");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_order_lines_organization_id_id_key" ON "purchase_order_lines"("organization_id", "id");

-- CreateIndex
CREATE INDEX "goods_receipts_organization_id_purchase_order_id_received_date_idx" ON "goods_receipts"("organization_id", "purchase_order_id", "received_date");

-- CreateIndex
CREATE INDEX "goods_receipts_organization_id_branch_id_status_idx" ON "goods_receipts"("organization_id", "branch_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "goods_receipts_organization_id_receipt_number_key" ON "goods_receipts"("organization_id", "receipt_number");

-- CreateIndex
CREATE UNIQUE INDEX "goods_receipts_organization_id_id_key" ON "goods_receipts"("organization_id", "id");

-- CreateIndex
CREATE INDEX "goods_receipt_lines_organization_id_receipt_id_idx" ON "goods_receipt_lines"("organization_id", "receipt_id");

-- CreateIndex
CREATE UNIQUE INDEX "goods_receipt_lines_organization_id_id_key" ON "goods_receipt_lines"("organization_id", "id");

-- CreateIndex
CREATE INDEX "stock_issues_organization_id_branch_id_status_required_date_idx" ON "stock_issues"("organization_id", "branch_id", "status", "required_date");

-- CreateIndex
CREATE UNIQUE INDEX "stock_issues_organization_id_issue_number_key" ON "stock_issues"("organization_id", "issue_number");

-- CreateIndex
CREATE UNIQUE INDEX "stock_issues_organization_id_id_key" ON "stock_issues"("organization_id", "id");

-- CreateIndex
CREATE INDEX "stock_issue_lines_organization_id_issue_id_idx" ON "stock_issue_lines"("organization_id", "issue_id");

-- CreateIndex
CREATE UNIQUE INDEX "stock_issue_lines_organization_id_id_key" ON "stock_issue_lines"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "stock_issue_lines_organization_id_issue_id_item_id_key" ON "stock_issue_lines"("organization_id", "issue_id", "item_id");

-- CreateIndex
CREATE INDEX "stock_transfers_organization_id_branch_id_status_idx" ON "stock_transfers"("organization_id", "branch_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "stock_transfers_organization_id_transfer_number_key" ON "stock_transfers"("organization_id", "transfer_number");

-- CreateIndex
CREATE UNIQUE INDEX "stock_transfers_organization_id_id_key" ON "stock_transfers"("organization_id", "id");

-- CreateIndex
CREATE INDEX "stock_transfer_lines_organization_id_transfer_id_idx" ON "stock_transfer_lines"("organization_id", "transfer_id");

-- CreateIndex
CREATE UNIQUE INDEX "stock_transfer_lines_organization_id_id_key" ON "stock_transfer_lines"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "stock_transfer_lines_organization_id_transfer_id_item_id_key" ON "stock_transfer_lines"("organization_id", "transfer_id", "item_id");

-- CreateIndex
CREATE INDEX "stock_adjustments_organization_id_branch_id_status_idx" ON "stock_adjustments"("organization_id", "branch_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "stock_adjustments_organization_id_adjustment_number_key" ON "stock_adjustments"("organization_id", "adjustment_number");

-- CreateIndex
CREATE UNIQUE INDEX "stock_adjustments_organization_id_id_key" ON "stock_adjustments"("organization_id", "id");

-- CreateIndex
CREATE INDEX "stock_adjustment_lines_organization_id_adjustment_id_idx" ON "stock_adjustment_lines"("organization_id", "adjustment_id");

-- CreateIndex
CREATE UNIQUE INDEX "stock_adjustment_lines_organization_id_id_key" ON "stock_adjustment_lines"("organization_id", "id");

-- CreateIndex
CREATE INDEX "stock_count_sessions_organization_id_branch_id_status_count_date_idx" ON "stock_count_sessions"("organization_id", "branch_id", "status", "count_date");

-- CreateIndex
CREATE UNIQUE INDEX "stock_count_sessions_organization_id_count_number_key" ON "stock_count_sessions"("organization_id", "count_number");

-- CreateIndex
CREATE UNIQUE INDEX "stock_count_sessions_organization_id_id_key" ON "stock_count_sessions"("organization_id", "id");

-- CreateIndex
CREATE INDEX "stock_count_lines_organization_id_session_id_idx" ON "stock_count_lines"("organization_id", "session_id");

-- CreateIndex
CREATE UNIQUE INDEX "stock_count_lines_organization_id_session_id_item_id_key" ON "stock_count_lines"("organization_id", "session_id", "item_id");

-- CreateIndex
CREATE UNIQUE INDEX "stock_count_lines_organization_id_id_key" ON "stock_count_lines"("organization_id", "id");

-- CreateIndex
CREATE INDEX "fixed_asset_categories_organization_id_is_active_idx" ON "fixed_asset_categories"("organization_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "fixed_asset_categories_organization_id_code_key" ON "fixed_asset_categories"("organization_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "fixed_asset_categories_organization_id_id_key" ON "fixed_asset_categories"("organization_id", "id");

-- CreateIndex
CREATE INDEX "fixed_assets_organization_id_branch_id_operational_status_idx" ON "fixed_assets"("organization_id", "branch_id", "operational_status");

-- CreateIndex
CREATE INDEX "fixed_assets_organization_id_category_id_idx" ON "fixed_assets"("organization_id", "category_id");

-- CreateIndex
CREATE INDEX "fixed_assets_organization_id_custodian_employee_id_idx" ON "fixed_assets"("organization_id", "custodian_employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "fixed_assets_organization_id_asset_number_key" ON "fixed_assets"("organization_id", "asset_number");

-- CreateIndex
CREATE UNIQUE INDEX "fixed_assets_organization_id_serial_number_key" ON "fixed_assets"("organization_id", "serial_number");

-- CreateIndex
CREATE UNIQUE INDEX "fixed_assets_organization_id_id_key" ON "fixed_assets"("organization_id", "id");

-- CreateIndex
CREATE INDEX "fixed_asset_assignments_organization_id_asset_id_effective_date_idx" ON "fixed_asset_assignments"("organization_id", "asset_id", "effective_date");

-- CreateIndex
CREATE UNIQUE INDEX "fixed_asset_assignments_organization_id_id_key" ON "fixed_asset_assignments"("organization_id", "id");

-- CreateIndex
CREATE INDEX "fixed_asset_maintenance_organization_id_asset_id_request_date_idx" ON "fixed_asset_maintenance"("organization_id", "asset_id", "request_date");

-- CreateIndex
CREATE INDEX "fixed_asset_maintenance_organization_id_branch_id_status_idx" ON "fixed_asset_maintenance"("organization_id", "branch_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "fixed_asset_maintenance_organization_id_id_key" ON "fixed_asset_maintenance"("organization_id", "id");

-- CreateIndex
CREATE INDEX "fixed_asset_audit_sessions_organization_id_branch_id_status_audit_date_idx" ON "fixed_asset_audit_sessions"("organization_id", "branch_id", "status", "audit_date");

-- CreateIndex
CREATE UNIQUE INDEX "fixed_asset_audit_sessions_organization_id_audit_number_key" ON "fixed_asset_audit_sessions"("organization_id", "audit_number");

-- CreateIndex
CREATE UNIQUE INDEX "fixed_asset_audit_sessions_organization_id_id_key" ON "fixed_asset_audit_sessions"("organization_id", "id");

-- CreateIndex
CREATE INDEX "fixed_asset_audit_lines_organization_id_session_id_idx" ON "fixed_asset_audit_lines"("organization_id", "session_id");

-- CreateIndex
CREATE UNIQUE INDEX "fixed_asset_audit_lines_organization_id_session_id_asset_id_key" ON "fixed_asset_audit_lines"("organization_id", "session_id", "asset_id");

-- CreateIndex
CREATE UNIQUE INDEX "fixed_asset_audit_lines_organization_id_id_key" ON "fixed_asset_audit_lines"("organization_id", "id");

-- CreateIndex
CREATE INDEX "fixed_asset_disposals_organization_id_asset_id_disposal_date_idx" ON "fixed_asset_disposals"("organization_id", "asset_id", "disposal_date");

-- CreateIndex
CREATE INDEX "fixed_asset_disposals_organization_id_branch_id_status_idx" ON "fixed_asset_disposals"("organization_id", "branch_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "fixed_asset_disposals_organization_id_disposal_number_key" ON "fixed_asset_disposals"("organization_id", "disposal_number");

-- CreateIndex
CREATE UNIQUE INDEX "fixed_asset_disposals_organization_id_id_key" ON "fixed_asset_disposals"("organization_id", "id");

-- CreateIndex
CREATE INDEX "procurement_events_organization_id_entity_type_entity_id_created_at_idx" ON "procurement_events"("organization_id", "entity_type", "entity_id", "created_at");

-- CreateIndex
CREATE INDEX "procurement_events_organization_id_branch_id_created_at_idx" ON "procurement_events"("organization_id", "branch_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "procurement_events_organization_id_id_key" ON "procurement_events"("organization_id", "id");

-- CreateIndex
CREATE INDEX "procurement_documents_organization_id_branch_id_entity_type_entity_id_idx" ON "procurement_documents"("organization_id", "branch_id", "entity_type", "entity_id");

-- CreateIndex
CREATE UNIQUE INDEX "procurement_documents_organization_id_entity_type_entity_id_attachment_id_key" ON "procurement_documents"("organization_id", "entity_type", "entity_id", "attachment_id");

-- CreateIndex
CREATE UNIQUE INDEX "procurement_documents_organization_id_id_key" ON "procurement_documents"("organization_id", "id");

-- ---------------------------------------------------------------------------
-- Task 019 integrity triggers
-- ---------------------------------------------------------------------------
CREATE TRIGGER "inventory_stocks_validate"
BEFORE INSERT ON "inventory_stocks"
WHEN NEW."quantity_on_hand" < 0
  OR NEW."quantity_reserved" < 0
  OR NEW."quantity_reserved" > NEW."quantity_on_hand"
  OR NEW."total_value_minor" < 0
  OR NEW."average_cost_minor" < 0
BEGIN SELECT RAISE(ABORT, 'invalid inventory stock'); END;

CREATE TRIGGER "inventory_stocks_validate_update"
BEFORE UPDATE ON "inventory_stocks"
WHEN NEW."quantity_on_hand" < 0
  OR NEW."quantity_reserved" < 0
  OR NEW."quantity_reserved" > NEW."quantity_on_hand"
  OR NEW."total_value_minor" < 0
  OR NEW."average_cost_minor" < 0
BEGIN SELECT RAISE(ABORT, 'invalid inventory stock'); END;

CREATE TRIGGER "inventory_movements_validate"
BEFORE INSERT ON "inventory_movements"
WHEN NEW."quantity" <= 0
  OR NEW."unit_cost_minor" < 0
  OR NEW."total_cost_minor" < 0
  OR NEW."direction" NOT IN ('IN','OUT','TRANSFER')
  OR NEW."status" NOT IN ('POSTED','REVERSED')
BEGIN SELECT RAISE(ABORT, 'invalid inventory movement'); END;

CREATE TRIGGER "purchase_requisitions_validate"
BEFORE INSERT ON "purchase_requisitions"
WHEN NEW."estimated_total_minor" < 0
  OR NEW."status" NOT IN ('DRAFT','SUBMITTED','UNDER_REVIEW','RETURNED','APPROVED','REJECTED','CONVERTED','CANCELLED')
BEGIN SELECT RAISE(ABORT, 'invalid purchase requisition'); END;

CREATE TRIGGER "purchase_orders_validate"
BEFORE INSERT ON "purchase_orders"
WHEN NEW."subtotal_minor" < 0
  OR NEW."discount_minor" < 0
  OR NEW."additional_cost_minor" < 0
  OR NEW."total_minor" < 0
  OR NEW."status" NOT IN ('DRAFT','PENDING_APPROVAL','APPROVED','SENT','PARTIALLY_RECEIVED','FULLY_RECEIVED','CLOSED','CANCELLED')
BEGIN SELECT RAISE(ABORT, 'invalid purchase order'); END;

CREATE TRIGGER "goods_receipt_lines_validate"
BEFORE INSERT ON "goods_receipt_lines"
WHEN NEW."received_quantity" < 0
  OR NEW."accepted_quantity" < 0
  OR NEW."rejected_quantity" < 0
  OR NEW."damaged_quantity" < 0
  OR NEW."accepted_quantity" + NEW."rejected_quantity" <> NEW."received_quantity"
  OR NEW."damaged_quantity" > NEW."rejected_quantity"
  OR NEW."unit_cost_minor" < 0
BEGIN SELECT RAISE(ABORT, 'invalid goods receipt line'); END;

CREATE TRIGGER "stock_issue_lines_validate"
BEFORE INSERT ON "stock_issue_lines"
WHEN NEW."requested_quantity" <= 0
  OR NEW."approved_quantity" < 0
  OR NEW."issued_quantity" < 0
  OR NEW."issued_quantity" > NEW."approved_quantity"
BEGIN SELECT RAISE(ABORT, 'invalid stock issue line'); END;

CREATE TRIGGER "stock_transfer_lines_validate"
BEFORE INSERT ON "stock_transfer_lines"
WHEN NEW."quantity" <= 0
  OR NEW."dispatched_quantity" < 0
  OR NEW."received_quantity" < 0
  OR NEW."dispatched_quantity" > NEW."quantity"
  OR NEW."received_quantity" > NEW."dispatched_quantity"
BEGIN SELECT RAISE(ABORT, 'invalid stock transfer line'); END;

CREATE TRIGGER "stock_adjustment_lines_validate"
BEFORE INSERT ON "stock_adjustment_lines"
WHEN NEW."quantity" <= 0 OR NEW."unit_cost_minor" < 0
BEGIN SELECT RAISE(ABORT, 'invalid stock adjustment line'); END;

CREATE TRIGGER "stock_count_lines_validate"
BEFORE INSERT ON "stock_count_lines"
WHEN NEW."expected_quantity" < 0
  OR NEW."counted_quantity" < 0
  OR (NEW."counted_quantity" IS NOT NULL AND NEW."variance_quantity" IS NOT NULL AND NEW."variance_quantity" <> NEW."counted_quantity" - NEW."expected_quantity")
BEGIN SELECT RAISE(ABORT, 'invalid stock count line'); END;

CREATE TRIGGER "fixed_assets_validate"
BEFORE INSERT ON "fixed_assets"
WHEN NEW."acquisition_cost_minor" < 0
  OR NEW."condition" NOT IN ('NEW','GOOD','FAIR','POOR','DAMAGED')
  OR NEW."operational_status" NOT IN ('IN_USE','IDLE','UNDER_MAINTENANCE','LOST','DISPOSED','RETIRED')
BEGIN SELECT RAISE(ABORT, 'invalid fixed asset'); END;

CREATE TRIGGER "fixed_asset_disposals_validate"
BEFORE INSERT ON "fixed_asset_disposals"
WHEN NEW."proceeds_minor" < 0
  OR NEW."status" NOT IN ('PENDING_APPROVAL','APPROVED','COMPLETED','CANCELLED')
BEGIN SELECT RAISE(ABORT, 'invalid fixed asset disposal'); END;

-- ---------------------------------------------------------------------------
-- Task 019 permissions. Both ADMIN and administrator receive all codes.
-- ---------------------------------------------------------------------------
INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description") VALUES
('perm-procurement-dashboard-view','procurement.dashboard.view','procurement.dashboard','view','branch','View procurement dashboard','عرض لوحة المشتريات','View procurement, inventory, and asset workflow status.'),
('perm-procurement-settings-manage','procurement.settings.manage','procurement.settings','manage','branch','Manage procurement settings','إدارة إعدادات المشتريات','Configure procurement numbering, approval, receipt, and valuation policies.'),
('perm-procurement-supplier-view','procurement.supplier.view','procurement.supplier','view','branch','View suppliers','عرض الموردين','View supplier directory and supporting documents.'),
('perm-procurement-supplier-manage','procurement.supplier.manage','procurement.supplier','manage','branch','Manage suppliers','إدارة الموردين','Create and update supplier records.'),
('perm-procurement-requisition-view','procurement.requisition.view','procurement.requisition','view','branch','View purchase requisitions','عرض طلبات الشراء','View purchase requisitions and approval history.'),
('perm-procurement-requisition-create','procurement.requisition.create','procurement.requisition','create','branch','Create purchase requisitions','إنشاء طلبات الشراء','Create and submit purchase requisitions.'),
('perm-procurement-requisition-approve','procurement.requisition.approve','procurement.requisition','approve','branch','Approve purchase requisitions','اعتماد طلبات الشراء','Approve, return, or reject purchase requisitions.'),
('perm-procurement-quotation-view','procurement.quotation.view','procurement.quotation','view','branch','View supplier quotations','عرض عروض الموردين','View supplier quotations and comparison data.'),
('perm-procurement-quotation-manage','procurement.quotation.manage','procurement.quotation','manage','branch','Manage supplier quotations','إدارة عروض الموردين','Record supplier quotations and supporting documents.'),
('perm-procurement-quotation-select','procurement.quotation.select','procurement.quotation','approve','branch','Approve supplier selection','اعتماد اختيار المورد','Record a documented supplier selection decision.'),
('perm-procurement-purchase-order-view','procurement.purchase_order.view','procurement.purchase_order','view','branch','View purchase orders','عرض أوامر الشراء','View purchase orders and their status.'),
('perm-procurement-purchase-order-create','procurement.purchase_order.create','procurement.purchase_order','create','branch','Create purchase orders','إنشاء أوامر الشراء','Create purchase orders from approved requisitions.'),
('perm-procurement-purchase-order-approve','procurement.purchase_order.approve','procurement.purchase_order','approve','branch','Approve purchase orders','اعتماد أوامر الشراء','Approve, send, close, or cancel purchase orders.'),
('perm-procurement-receipt-view','procurement.receipt.view','procurement.receipt','view','branch','View goods receipts','عرض إيصالات الاستلام','View goods receipt notes and receiving history.'),
('perm-procurement-receipt-post','procurement.receipt.post','procurement.receipt','manage','branch','Receive goods','استلام البضائع','Create and post goods receipt notes.'),
('perm-procurement-receipt-exception','procurement.receipt.exception','procurement.receipt','approve','branch','Approve receipt exceptions','اعتماد استثناءات الاستلام','Approve excess or exception receipts when enabled.'),
('perm-inventory-item-view','inventory.item.view','inventory.item','view','branch','View inventory items','عرض أصناف المخزون','View inventory items, categories, and units.'),
('perm-inventory-item-manage','inventory.item.manage','inventory.item','manage','branch','Manage inventory items','إدارة أصناف المخزون','Create and update inventory categories, units, and items.'),
('perm-inventory-warehouse-view','inventory.warehouse.view','inventory.warehouse','view','branch','View warehouses','عرض المستودعات','View warehouses, locations, and balances.'),
('perm-inventory-warehouse-manage','inventory.warehouse.manage','inventory.warehouse','manage','branch','Manage warehouses','إدارة المستودعات','Create and update warehouses and storage locations.'),
('perm-inventory-stock-view','inventory.stock.view','inventory.stock','view','branch','View stock and movements','عرض المخزون والحركات','View stock balances and immutable movement history.'),
('perm-inventory-issue-view','inventory.issue.view','inventory.issue','view','branch','View stock issues','عرض صرف المخزون','View internal stock requests and issue history.'),
('perm-inventory-issue-create','inventory.issue.create','inventory.issue','create','branch','Create stock issues','إنشاء صرف المخزون','Create and submit internal stock requests.'),
('perm-inventory-issue-approve','inventory.issue.approve','inventory.issue','approve','branch','Approve and post stock issues','اعتماد وترحيل صرف المخزون','Approve stock requests and post authorized issues.'),
('perm-inventory-transfer-view','inventory.transfer.view','inventory.transfer','view','branch','View stock transfers','عرض تحويلات المخزون','View warehouse transfer requests and history.'),
('perm-inventory-transfer-manage','inventory.transfer.manage','inventory.transfer','manage','branch','Manage stock transfers','إدارة تحويلات المخزون','Create, approve, dispatch, and receive stock transfers.'),
('perm-inventory-adjustment-view','inventory.adjustment.view','inventory.adjustment','view','branch','View stock adjustments','عرض تسويات المخزون','View adjustments, write-offs, and disposal records.'),
('perm-inventory-adjustment-manage','inventory.adjustment.manage','inventory.adjustment','manage','branch','Manage stock adjustments','إدارة تسويات المخزون','Create, approve, and post stock adjustments and write-offs.'),
('perm-inventory-stocktake-view','inventory.stocktake.view','inventory.stocktake','view','branch','View stocktaking sessions','عرض جلسات الجرد','View physical inventory count sessions and results.'),
('perm-inventory-stocktake-manage','inventory.stocktake.manage','inventory.stocktake','manage','branch','Conduct stocktaking','تنفيذ الجرد','Create count sessions and record counted quantities.'),
('perm-inventory-stocktake-approve','inventory.stocktake.approve','inventory.stocktake','approve','branch','Approve stocktaking results','اعتماد نتائج الجرد','Review, approve, and post stock count variances.'),
('perm-inventory-valuation-view','inventory.valuation.view','inventory.valuation','view','branch','View inventory valuation','عرض تقييم المخزون','View weighted-average inventory valuation and cost reports.'),
('perm-inventory-report-view','inventory.report.view','inventory.report','view','branch','View inventory reports','عرض تقارير المخزون','View stock, movement, low-stock, and procurement reports.'),
('perm-inventory-report-export','inventory.report.export','inventory.report','export','branch','Export inventory reports','تصدير تقارير المخزون','Export authorized inventory and procurement reports.'),
('perm-assets-view','assets.view','assets','view','branch','View fixed assets','عرض الأصول الثابتة','View the fixed asset register and custody history.'),
('perm-assets-manage','assets.manage','assets','manage','branch','Manage fixed assets','إدارة الأصول الثابتة','Create and update fixed asset records and categories.'),
('perm-assets-assign','assets.assign','assets','manage','branch','Assign and transfer assets','تسليم وتحويل الأصول','Record asset custody, location, and department changes.'),
('perm-assets-maintain','assets.maintain','assets','manage','branch','Manage asset maintenance','إدارة صيانة الأصول','Record asset maintenance and warranty information.'),
('perm-assets-audit','assets.audit','assets','manage','branch','Conduct asset audits','تنفيذ جرد الأصول','Create and approve fixed asset verification sessions.'),
('perm-assets-dispose','assets.dispose','assets','approve','branch','Approve asset disposal','اعتماد التخلص من الأصول','Approve and complete controlled asset disposal.'),
('perm-assets-report-view','assets.report.view','assets.report','view','branch','View asset reports','عرض تقارير الأصول','View fixed asset registers, maintenance, and disposal reports.'),
('perm-assets-report-export','assets.report.export','assets.report','export','branch','Export asset reports','تصدير تقارير الأصول','Export authorized fixed asset reports.');

INSERT OR IGNORE INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
CROSS JOIN "permissions" p
WHERE r."code" IN ('ADMIN', 'administrator')
  AND (p."code" LIKE 'procurement.%' OR p."code" LIKE 'inventory.%' OR p."code" LIKE 'assets.%');
