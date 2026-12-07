-- CreateTable
CREATE TABLE "transportation_settings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "academic_year_id" TEXT NOT NULL,
    "is_enabled" BOOLEAN NOT NULL DEFAULT false,
    "service_days" TEXT NOT NULL DEFAULT '1,2,3,4,5',
    "morning_enabled" BOOLEAN NOT NULL DEFAULT true,
    "afternoon_enabled" BOOLEAN NOT NULL DEFAULT true,
    "morning_start" TEXT,
    "morning_end" TEXT,
    "afternoon_start" TEXT,
    "afternoon_end" TEXT,
    "max_passengers_per_vehicle" INTEGER,
    "allow_student_subscriptions" BOOLEAN NOT NULL DEFAULT true,
    "require_active_enrollment" BOOLEAN NOT NULL DEFAULT true,
    "require_approval" BOOLEAN NOT NULL DEFAULT true,
    "allow_route_changes" BOOLEAN NOT NULL DEFAULT false,
    "allow_authorized_exceptions" BOOLEAN NOT NULL DEFAULT true,
    "cancellation_notice_days" INTEGER NOT NULL DEFAULT 0,
    "suspension_max_days" INTEGER,
    "require_trip_reconciliation" BOOLEAN NOT NULL DEFAULT true,
    "charge_currency_code" TEXT,
    "notes" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "transportation_settings_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "transportation_settings_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_settings_organization_id_academic_year_id_fkey" FOREIGN KEY ("organization_id", "academic_year_id") REFERENCES "academic_years" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "transportation_vehicles" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "vehicle_number" TEXT NOT NULL,
    "registration_plate" TEXT NOT NULL,
    "vehicle_type" TEXT NOT NULL,
    "manufacturer" TEXT,
    "model" TEXT,
    "model_year" INTEGER,
    "passenger_capacity" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "registration_expiry" DATETIME,
    "insurance_expiry" DATETIME,
    "inspection_expiry" DATETIME,
    "maintenance_notes" TEXT,
    "notes" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "transportation_vehicles_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_vehicles_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "transportation_vehicle_status_history" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "vehicle_id" TEXT NOT NULL,
    "from_status" TEXT,
    "to_status" TEXT NOT NULL,
    "reason" TEXT,
    "changed_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "transportation_vehicle_status_history_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_vehicle_status_history_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_vehicle_status_history_organization_id_vehicle_id_fkey" FOREIGN KEY ("organization_id", "vehicle_id") REFERENCES "transportation_vehicles" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "transportation_vehicle_documents" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "vehicle_id" TEXT NOT NULL,
    "attachment_id" TEXT NOT NULL,
    "document_type" TEXT NOT NULL,
    "expires_at" DATETIME,
    "notes" TEXT,
    "uploaded_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "transportation_vehicle_documents_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_vehicle_documents_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_vehicle_documents_organization_id_vehicle_id_fkey" FOREIGN KEY ("organization_id", "vehicle_id") REFERENCES "transportation_vehicles" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_vehicle_documents_organization_id_attachment_id_fkey" FOREIGN KEY ("organization_id", "attachment_id") REFERENCES "attachments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "transportation_vehicle_maintenance" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "vehicle_id" TEXT NOT NULL,
    "maintenance_type" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'COMPLETED',
    "maintenance_date" DATETIME NOT NULL,
    "mileage" INTEGER,
    "cost_minor" INTEGER,
    "currency_code" TEXT,
    "service_provider" TEXT,
    "next_maintenance_date" DATETIME,
    "unavailable_from" DATETIME,
    "unavailable_to" DATETIME,
    "notes" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "transportation_vehicle_maintenance_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_vehicle_maintenance_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_vehicle_maintenance_organization_id_vehicle_id_fkey" FOREIGN KEY ("organization_id", "vehicle_id") REFERENCES "transportation_vehicles" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "transportation_staff" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "staff_type" TEXT NOT NULL,
    "employee_reference" TEXT,
    "license_number" TEXT,
    "license_class" TEXT,
    "license_expiry" DATETIME,
    "contact_phone" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "notes" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "transportation_staff_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_staff_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_staff_organization_id_user_id_fkey" FOREIGN KEY ("organization_id", "user_id") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "transportation_staff_vehicle_assignments" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "staff_id" TEXT NOT NULL,
    "vehicle_id" TEXT NOT NULL,
    "assigned_from" DATETIME NOT NULL,
    "assigned_to" DATETIME,
    "reason" TEXT,
    "assigned_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "transportation_staff_vehicle_assignments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_staff_vehicle_assignments_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_staff_vehicle_assignments_organization_id_staff_id_fkey" FOREIGN KEY ("organization_id", "staff_id") REFERENCES "transportation_staff" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_staff_vehicle_assignments_organization_id_vehicle_id_fkey" FOREIGN KEY ("organization_id", "vehicle_id") REFERENCES "transportation_vehicles" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "transportation_routes" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "academic_year_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "direction" TEXT NOT NULL DEFAULT 'BOTH',
    "operating_days" TEXT NOT NULL DEFAULT '1,2,3,4,5',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "default_vehicle_id" TEXT,
    "default_driver_id" TEXT,
    "default_supervisor_id" TEXT,
    "notes" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "transportation_routes_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_routes_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_routes_organization_id_academic_year_id_fkey" FOREIGN KEY ("organization_id", "academic_year_id") REFERENCES "academic_years" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_routes_organization_id_default_vehicle_id_fkey" FOREIGN KEY ("organization_id", "default_vehicle_id") REFERENCES "transportation_vehicles" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_routes_organization_id_default_driver_id_fkey" FOREIGN KEY ("organization_id", "default_driver_id") REFERENCES "transportation_staff" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_routes_organization_id_default_supervisor_id_fkey" FOREIGN KEY ("organization_id", "default_supervisor_id") REFERENCES "transportation_staff" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "transportation_stops" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "route_id" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "address_en" TEXT,
    "address_ar" TEXT,
    "expected_time" TEXT NOT NULL,
    "latitude" TEXT,
    "longitude" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "transportation_stops_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_stops_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_stops_organization_id_route_id_fkey" FOREIGN KEY ("organization_id", "route_id") REFERENCES "transportation_routes" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "transportation_subscriptions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "academic_year_id" TEXT NOT NULL,
    "route_id" TEXT NOT NULL,
    "pickup_stop_id" TEXT NOT NULL,
    "dropoff_stop_id" TEXT NOT NULL,
    "service_period" TEXT NOT NULL,
    "start_date" DATETIME NOT NULL,
    "end_date" DATETIME NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING_APPROVAL',
    "approved_by" TEXT,
    "approved_at" DATETIME,
    "suspension_reason" TEXT,
    "cancellation_reason" TEXT,
    "exception_reason" TEXT,
    "notes" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "transportation_subscriptions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_subscriptions_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_subscriptions_organization_id_student_id_fkey" FOREIGN KEY ("organization_id", "student_id") REFERENCES "students" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_subscriptions_organization_id_academic_year_id_fkey" FOREIGN KEY ("organization_id", "academic_year_id") REFERENCES "academic_years" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_subscriptions_organization_id_route_id_fkey" FOREIGN KEY ("organization_id", "route_id") REFERENCES "transportation_routes" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_subscriptions_organization_id_pickup_stop_id_fkey" FOREIGN KEY ("organization_id", "pickup_stop_id") REFERENCES "transportation_stops" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_subscriptions_organization_id_dropoff_stop_id_fkey" FOREIGN KEY ("organization_id", "dropoff_stop_id") REFERENCES "transportation_stops" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "transportation_subscription_history" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "subscription_id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "from_status" TEXT,
    "to_status" TEXT,
    "details" TEXT,
    "changed_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "transportation_subscription_history_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_subscription_history_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_subscription_history_organization_id_subscription_id_fkey" FOREIGN KEY ("organization_id", "subscription_id") REFERENCES "transportation_subscriptions" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "transportation_trips" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "route_id" TEXT NOT NULL,
    "academic_year_id" TEXT NOT NULL,
    "service_date" DATETIME NOT NULL,
    "service_period" TEXT NOT NULL,
    "vehicle_id" TEXT NOT NULL,
    "driver_id" TEXT,
    "supervisor_id" TEXT,
    "scheduled_start" DATETIME NOT NULL,
    "scheduled_end" DATETIME NOT NULL,
    "actual_start" DATETIME,
    "actual_end" DATETIME,
    "status" TEXT NOT NULL DEFAULT 'PLANNED',
    "notes" TEXT,
    "cancellation_reason" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "transportation_trips_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_trips_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_trips_organization_id_route_id_fkey" FOREIGN KEY ("organization_id", "route_id") REFERENCES "transportation_routes" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_trips_organization_id_academic_year_id_fkey" FOREIGN KEY ("organization_id", "academic_year_id") REFERENCES "academic_years" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_trips_organization_id_vehicle_id_fkey" FOREIGN KEY ("organization_id", "vehicle_id") REFERENCES "transportation_vehicles" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_trips_organization_id_driver_id_fkey" FOREIGN KEY ("organization_id", "driver_id") REFERENCES "transportation_staff" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_trips_organization_id_supervisor_id_fkey" FOREIGN KEY ("organization_id", "supervisor_id") REFERENCES "transportation_staff" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "transportation_trip_stops" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "trip_id" TEXT NOT NULL,
    "stop_id" TEXT,
    "sequence" INTEGER NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "address_en" TEXT,
    "address_ar" TEXT,
    "expected_time" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "transportation_trip_stops_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_trip_stops_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_trip_stops_organization_id_trip_id_fkey" FOREIGN KEY ("organization_id", "trip_id") REFERENCES "transportation_trips" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_trip_stops_organization_id_stop_id_fkey" FOREIGN KEY ("organization_id", "stop_id") REFERENCES "transportation_stops" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "transportation_trip_students" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "trip_id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "subscription_id" TEXT NOT NULL,
    "pickup_stop_id" TEXT,
    "dropoff_stop_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'EXPECTED',
    "boarded_at" DATETIME,
    "dropped_off_at" DATETIME,
    "notes" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "transportation_trip_students_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_trip_students_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_trip_students_organization_id_trip_id_fkey" FOREIGN KEY ("organization_id", "trip_id") REFERENCES "transportation_trips" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_trip_students_organization_id_student_id_fkey" FOREIGN KEY ("organization_id", "student_id") REFERENCES "students" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_trip_students_organization_id_subscription_id_fkey" FOREIGN KEY ("organization_id", "subscription_id") REFERENCES "transportation_subscriptions" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_trip_students_organization_id_pickup_stop_id_fkey" FOREIGN KEY ("organization_id", "pickup_stop_id") REFERENCES "transportation_stops" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_trip_students_organization_id_dropoff_stop_id_fkey" FOREIGN KEY ("organization_id", "dropoff_stop_id") REFERENCES "transportation_stops" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "transportation_movement_events" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "trip_id" TEXT NOT NULL,
    "trip_student_id" TEXT NOT NULL,
    "event_type" TEXT NOT NULL,
    "event_at" DATETIME NOT NULL,
    "stop_id" TEXT,
    "recorded_by" TEXT NOT NULL,
    "notes" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "transportation_movement_events_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_movement_events_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_movement_events_organization_id_trip_id_fkey" FOREIGN KEY ("organization_id", "trip_id") REFERENCES "transportation_trips" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_movement_events_organization_id_trip_student_id_fkey" FOREIGN KEY ("organization_id", "trip_student_id") REFERENCES "transportation_trip_students" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_movement_events_organization_id_stop_id_fkey" FOREIGN KEY ("organization_id", "stop_id") REFERENCES "transportation_stops" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "transportation_incidents" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "trip_id" TEXT,
    "student_id" TEXT,
    "subscription_id" TEXT,
    "type" TEXT NOT NULL,
    "severity" TEXT NOT NULL DEFAULT 'MEDIUM',
    "occurred_at" DATETIME NOT NULL,
    "description" TEXT NOT NULL,
    "action_taken" TEXT,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "resolution" TEXT,
    "reported_by" TEXT NOT NULL,
    "reviewer_id" TEXT,
    "resolved_at" DATETIME,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    "transportationStopId" TEXT,
    CONSTRAINT "transportation_incidents_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_incidents_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_incidents_organization_id_trip_id_fkey" FOREIGN KEY ("organization_id", "trip_id") REFERENCES "transportation_trips" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_incidents_organization_id_student_id_fkey" FOREIGN KEY ("organization_id", "student_id") REFERENCES "students" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_incidents_organization_id_subscription_id_fkey" FOREIGN KEY ("organization_id", "subscription_id") REFERENCES "transportation_subscriptions" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_incidents_transportationStopId_fkey" FOREIGN KEY ("transportationStopId") REFERENCES "transportation_stops" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "transportation_incident_history" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "incident_id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "details" TEXT,
    "changed_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "transportation_incident_history_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_incident_history_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_incident_history_organization_id_incident_id_fkey" FOREIGN KEY ("organization_id", "incident_id") REFERENCES "transportation_incidents" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "transportation_fee_rules" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "academic_year_id" TEXT NOT NULL,
    "route_id" TEXT,
    "service_period" TEXT NOT NULL,
    "billing_cycle" TEXT NOT NULL,
    "amount_minor" INTEGER NOT NULL,
    "currency_code" TEXT NOT NULL,
    "description_en" TEXT,
    "description_ar" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "effective_from" DATETIME,
    "effective_to" DATETIME,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "transportation_fee_rules_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_fee_rules_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_fee_rules_organization_id_academic_year_id_fkey" FOREIGN KEY ("organization_id", "academic_year_id") REFERENCES "academic_years" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_fee_rules_organization_id_route_id_fkey" FOREIGN KEY ("organization_id", "route_id") REFERENCES "transportation_routes" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "transportation_charges" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "subscription_id" TEXT NOT NULL,
    "period_key" TEXT NOT NULL,
    "billing_cycle" TEXT NOT NULL,
    "amount_minor" INTEGER NOT NULL,
    "currency_code" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING_APPROVAL',
    "invoice_id" TEXT,
    "approved_by" TEXT,
    "approved_at" DATETIME,
    "rejection_reason" TEXT,
    "created_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "transportation_charges_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_charges_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_charges_organization_id_subscription_id_fkey" FOREIGN KEY ("organization_id", "subscription_id") REFERENCES "transportation_subscriptions" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transportation_charges_organization_id_invoice_id_fkey" FOREIGN KEY ("organization_id", "invoice_id") REFERENCES "invoices" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "transportation_settings_organization_id_branch_id_idx" ON "transportation_settings"("organization_id", "branch_id");

-- CreateIndex
CREATE UNIQUE INDEX "transportation_settings_organization_id_branch_id_academic_year_id_key" ON "transportation_settings"("organization_id", "branch_id", "academic_year_id");

-- CreateIndex
CREATE UNIQUE INDEX "transportation_settings_organization_id_id_key" ON "transportation_settings"("organization_id", "id");

-- CreateIndex
CREATE INDEX "transportation_vehicles_organization_id_branch_id_status_idx" ON "transportation_vehicles"("organization_id", "branch_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "transportation_vehicles_organization_id_vehicle_number_key" ON "transportation_vehicles"("organization_id", "vehicle_number");

-- CreateIndex
CREATE UNIQUE INDEX "transportation_vehicles_organization_id_registration_plate_key" ON "transportation_vehicles"("organization_id", "registration_plate");

-- CreateIndex
CREATE UNIQUE INDEX "transportation_vehicles_organization_id_id_key" ON "transportation_vehicles"("organization_id", "id");

-- CreateIndex
CREATE INDEX "transportation_vehicle_status_history_organization_id_vehicle_id_created_at_idx" ON "transportation_vehicle_status_history"("organization_id", "vehicle_id", "created_at");

-- CreateIndex
CREATE INDEX "transportation_vehicle_documents_organization_id_vehicle_id_document_type_idx" ON "transportation_vehicle_documents"("organization_id", "vehicle_id", "document_type");

-- CreateIndex
CREATE UNIQUE INDEX "transportation_vehicle_documents_organization_id_vehicle_id_attachment_id_key" ON "transportation_vehicle_documents"("organization_id", "vehicle_id", "attachment_id");

-- CreateIndex
CREATE INDEX "transportation_vehicle_maintenance_organization_id_vehicle_id_maintenance_date_idx" ON "transportation_vehicle_maintenance"("organization_id", "vehicle_id", "maintenance_date");

-- CreateIndex
CREATE INDEX "transportation_vehicle_maintenance_organization_id_branch_id_status_idx" ON "transportation_vehicle_maintenance"("organization_id", "branch_id", "status");

-- CreateIndex
CREATE INDEX "transportation_staff_organization_id_branch_id_staff_type_status_idx" ON "transportation_staff"("organization_id", "branch_id", "staff_type", "status");

-- CreateIndex
CREATE UNIQUE INDEX "transportation_staff_organization_id_user_id_staff_type_key" ON "transportation_staff"("organization_id", "user_id", "staff_type");

-- CreateIndex
CREATE UNIQUE INDEX "transportation_staff_organization_id_id_key" ON "transportation_staff"("organization_id", "id");

-- CreateIndex
CREATE INDEX "transportation_staff_vehicle_assignments_organization_id_staff_id_assigned_from_idx" ON "transportation_staff_vehicle_assignments"("organization_id", "staff_id", "assigned_from");

-- CreateIndex
CREATE INDEX "transportation_staff_vehicle_assignments_organization_id_vehicle_id_assigned_from_idx" ON "transportation_staff_vehicle_assignments"("organization_id", "vehicle_id", "assigned_from");

-- CreateIndex
CREATE INDEX "transportation_routes_organization_id_branch_id_status_idx" ON "transportation_routes"("organization_id", "branch_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "transportation_routes_organization_id_branch_id_academic_year_id_code_key" ON "transportation_routes"("organization_id", "branch_id", "academic_year_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "transportation_routes_organization_id_id_key" ON "transportation_routes"("organization_id", "id");

-- CreateIndex
CREATE INDEX "transportation_stops_organization_id_route_id_is_active_idx" ON "transportation_stops"("organization_id", "route_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "transportation_stops_organization_id_route_id_sequence_key" ON "transportation_stops"("organization_id", "route_id", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "transportation_stops_organization_id_id_key" ON "transportation_stops"("organization_id", "id");

-- CreateIndex
CREATE INDEX "transportation_subscriptions_organization_id_student_id_status_idx" ON "transportation_subscriptions"("organization_id", "student_id", "status");

-- CreateIndex
CREATE INDEX "transportation_subscriptions_organization_id_route_id_status_start_date_end_date_idx" ON "transportation_subscriptions"("organization_id", "route_id", "status", "start_date", "end_date");

-- CreateIndex
CREATE INDEX "transportation_subscriptions_organization_id_academic_year_id_status_idx" ON "transportation_subscriptions"("organization_id", "academic_year_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "transportation_subscriptions_organization_id_id_key" ON "transportation_subscriptions"("organization_id", "id");

-- CreateIndex
CREATE INDEX "transportation_subscription_history_organization_id_subscription_id_created_at_idx" ON "transportation_subscription_history"("organization_id", "subscription_id", "created_at");

-- CreateIndex
CREATE INDEX "transportation_trips_organization_id_branch_id_service_date_status_idx" ON "transportation_trips"("organization_id", "branch_id", "service_date", "status");

-- CreateIndex
CREATE INDEX "transportation_trips_organization_id_vehicle_id_service_date_idx" ON "transportation_trips"("organization_id", "vehicle_id", "service_date");

-- CreateIndex
CREATE UNIQUE INDEX "transportation_trips_organization_id_route_id_service_date_service_period_key" ON "transportation_trips"("organization_id", "route_id", "service_date", "service_period");

-- CreateIndex
CREATE UNIQUE INDEX "transportation_trips_organization_id_id_key" ON "transportation_trips"("organization_id", "id");

-- CreateIndex
CREATE INDEX "transportation_trip_stops_organization_id_trip_id_idx" ON "transportation_trip_stops"("organization_id", "trip_id");

-- CreateIndex
CREATE UNIQUE INDEX "transportation_trip_stops_organization_id_trip_id_sequence_key" ON "transportation_trip_stops"("organization_id", "trip_id", "sequence");

-- CreateIndex
CREATE INDEX "transportation_trip_students_organization_id_trip_id_status_idx" ON "transportation_trip_students"("organization_id", "trip_id", "status");

-- CreateIndex
CREATE INDEX "transportation_trip_students_organization_id_student_id_idx" ON "transportation_trip_students"("organization_id", "student_id");

-- CreateIndex
CREATE UNIQUE INDEX "transportation_trip_students_organization_id_trip_id_student_id_key" ON "transportation_trip_students"("organization_id", "trip_id", "student_id");

-- CreateIndex
CREATE UNIQUE INDEX "transportation_trip_students_organization_id_id_key" ON "transportation_trip_students"("organization_id", "id");

-- CreateIndex
CREATE INDEX "transportation_movement_events_organization_id_trip_id_event_at_idx" ON "transportation_movement_events"("organization_id", "trip_id", "event_at");

-- CreateIndex
CREATE INDEX "transportation_movement_events_organization_id_trip_student_id_event_at_idx" ON "transportation_movement_events"("organization_id", "trip_student_id", "event_at");

-- CreateIndex
CREATE INDEX "transportation_incidents_organization_id_branch_id_status_occurred_at_idx" ON "transportation_incidents"("organization_id", "branch_id", "status", "occurred_at");

-- CreateIndex
CREATE INDEX "transportation_incidents_organization_id_trip_id_idx" ON "transportation_incidents"("organization_id", "trip_id");

-- CreateIndex
CREATE INDEX "transportation_incidents_organization_id_student_id_idx" ON "transportation_incidents"("organization_id", "student_id");

-- CreateIndex
CREATE UNIQUE INDEX "transportation_incidents_organization_id_reference_key" ON "transportation_incidents"("organization_id", "reference");

-- CreateIndex
CREATE UNIQUE INDEX "transportation_incidents_organization_id_id_key" ON "transportation_incidents"("organization_id", "id");

-- CreateIndex
CREATE INDEX "transportation_incident_history_organization_id_incident_id_created_at_idx" ON "transportation_incident_history"("organization_id", "incident_id", "created_at");

-- CreateIndex
CREATE INDEX "transportation_fee_rules_organization_id_branch_id_academic_year_id_is_active_idx" ON "transportation_fee_rules"("organization_id", "branch_id", "academic_year_id", "is_active");

-- CreateIndex
CREATE INDEX "transportation_charges_organization_id_branch_id_status_idx" ON "transportation_charges"("organization_id", "branch_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "transportation_charges_organization_id_subscription_id_period_key_key" ON "transportation_charges"("organization_id", "subscription_id", "period_key");

-- CreateIndex
CREATE UNIQUE INDEX "transportation_charges_organization_id_id_key" ON "transportation_charges"("organization_id", "id");

-- Transportation partial uniqueness and history-protection constraints.
CREATE UNIQUE INDEX "transportation_subscriptions_active_student_period_key"
ON "transportation_subscriptions"("organization_id", "student_id", "academic_year_id", "service_period")
WHERE "status" IN ('PENDING_APPROVAL', 'ACTIVE', 'SUSPENDED');

CREATE TRIGGER "transportation_settings_validate_insert"
BEFORE INSERT ON "transportation_settings"
WHEN NEW."is_enabled" = 1
  AND (NEW."morning_enabled" = 0 AND NEW."afternoon_enabled" = 0)
BEGIN SELECT RAISE(ABORT, 'at least one transportation period must be enabled'); END;

CREATE TRIGGER "transportation_vehicles_validate_insert"
BEFORE INSERT ON "transportation_vehicles"
WHEN NEW."passenger_capacity" <= 0
  OR NEW."status" NOT IN ('ACTIVE', 'INACTIVE', 'UNDER_MAINTENANCE', 'OUT_OF_SERVICE', 'RETIRED')
  OR (NEW."model_year" IS NOT NULL AND (NEW."model_year" < 1950 OR NEW."model_year" > 2200))
BEGIN SELECT RAISE(ABORT, 'invalid transportation vehicle'); END;

CREATE TRIGGER "transportation_vehicles_validate_update"
BEFORE UPDATE ON "transportation_vehicles"
WHEN NEW."passenger_capacity" <= 0
  OR NEW."status" NOT IN ('ACTIVE', 'INACTIVE', 'UNDER_MAINTENANCE', 'OUT_OF_SERVICE', 'RETIRED')
  OR (NEW."model_year" IS NOT NULL AND (NEW."model_year" < 1950 OR NEW."model_year" > 2200))
BEGIN SELECT RAISE(ABORT, 'invalid transportation vehicle'); END;

CREATE TRIGGER "transportation_vehicle_status_history_no_update"
BEFORE UPDATE ON "transportation_vehicle_status_history"
BEGIN SELECT RAISE(ABORT, 'vehicle status history is immutable'); END;

CREATE TRIGGER "transportation_vehicle_status_history_no_delete"
BEFORE DELETE ON "transportation_vehicle_status_history"
BEGIN SELECT RAISE(ABORT, 'vehicle status history cannot be deleted'); END;

CREATE TRIGGER "transportation_vehicle_maintenance_validate_insert"
BEFORE INSERT ON "transportation_vehicle_maintenance"
WHEN NEW."maintenance_type" NOT IN ('PREVENTIVE', 'REPAIR', 'INSPECTION')
  OR NEW."status" NOT IN ('SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED')
  OR NEW."cost_minor" < 0
  OR (NEW."unavailable_from" IS NOT NULL AND NEW."unavailable_to" IS NOT NULL AND NEW."unavailable_to" <= NEW."unavailable_from")
BEGIN SELECT RAISE(ABORT, 'invalid vehicle maintenance record'); END;

CREATE TRIGGER "transportation_vehicle_maintenance_validate_update"
BEFORE UPDATE ON "transportation_vehicle_maintenance"
WHEN NEW."maintenance_type" NOT IN ('PREVENTIVE', 'REPAIR', 'INSPECTION')
  OR NEW."status" NOT IN ('SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED')
  OR NEW."cost_minor" < 0
  OR (NEW."unavailable_from" IS NOT NULL AND NEW."unavailable_to" IS NOT NULL AND NEW."unavailable_to" <= NEW."unavailable_from")
BEGIN SELECT RAISE(ABORT, 'invalid vehicle maintenance record'); END;

CREATE TRIGGER "transportation_vehicle_maintenance_no_delete"
BEFORE DELETE ON "transportation_vehicle_maintenance"
BEGIN SELECT RAISE(ABORT, 'vehicle maintenance records cannot be deleted'); END;

CREATE TRIGGER "transportation_staff_validate_insert"
BEFORE INSERT ON "transportation_staff"
WHEN NEW."staff_type" NOT IN ('DRIVER', 'SUPERVISOR')
  OR NEW."status" NOT IN ('ACTIVE', 'SUSPENDED', 'INACTIVE')
  OR (NEW."staff_type" = 'DRIVER' AND NEW."license_number" IS NULL)
BEGIN SELECT RAISE(ABORT, 'invalid transportation staff record'); END;

CREATE TRIGGER "transportation_staff_validate_update"
BEFORE UPDATE ON "transportation_staff"
WHEN NEW."staff_type" NOT IN ('DRIVER', 'SUPERVISOR')
  OR NEW."status" NOT IN ('ACTIVE', 'SUSPENDED', 'INACTIVE')
  OR (NEW."staff_type" = 'DRIVER' AND NEW."license_number" IS NULL)
BEGIN SELECT RAISE(ABORT, 'invalid transportation staff record'); END;

CREATE TRIGGER "transportation_staff_no_delete"
BEFORE DELETE ON "transportation_staff"
BEGIN SELECT RAISE(ABORT, 'transportation staff records cannot be deleted'); END;

CREATE TRIGGER "transportation_routes_validate_insert"
BEFORE INSERT ON "transportation_routes"
WHEN NEW."direction" NOT IN ('MORNING', 'AFTERNOON', 'BOTH')
  OR NEW."status" NOT IN ('ACTIVE', 'INACTIVE', 'SUSPENDED')
BEGIN SELECT RAISE(ABORT, 'invalid transportation route'); END;

CREATE TRIGGER "transportation_routes_validate_update"
BEFORE UPDATE ON "transportation_routes"
WHEN NEW."direction" NOT IN ('MORNING', 'AFTERNOON', 'BOTH')
  OR NEW."status" NOT IN ('ACTIVE', 'INACTIVE', 'SUSPENDED')
BEGIN SELECT RAISE(ABORT, 'invalid transportation route'); END;

CREATE TRIGGER "transportation_routes_no_delete"
BEFORE DELETE ON "transportation_routes"
BEGIN SELECT RAISE(ABORT, 'transportation routes cannot be deleted'); END;

CREATE TRIGGER "transportation_stops_no_delete"
BEFORE DELETE ON "transportation_stops"
BEGIN SELECT RAISE(ABORT, 'transportation stops cannot be deleted'); END;

CREATE TRIGGER "transportation_subscriptions_validate_insert"
BEFORE INSERT ON "transportation_subscriptions"
WHEN NEW."service_period" NOT IN ('MORNING', 'AFTERNOON', 'BOTH')
  OR NEW."status" NOT IN ('PENDING_APPROVAL', 'ACTIVE', 'SUSPENDED', 'CANCELLED', 'EXPIRED')
  OR NEW."end_date" <= NEW."start_date"
  OR (NEW."status" = 'ACTIVE' AND (NEW."approved_by" IS NULL OR NEW."approved_at" IS NULL))
  OR (NEW."status" = 'SUSPENDED' AND NEW."suspension_reason" IS NULL)
  OR (NEW."status" = 'CANCELLED' AND NEW."cancellation_reason" IS NULL)
BEGIN SELECT RAISE(ABORT, 'invalid transportation subscription'); END;

CREATE TRIGGER "transportation_subscriptions_validate_update"
BEFORE UPDATE ON "transportation_subscriptions"
WHEN NEW."service_period" NOT IN ('MORNING', 'AFTERNOON', 'BOTH')
  OR NEW."status" NOT IN ('PENDING_APPROVAL', 'ACTIVE', 'SUSPENDED', 'CANCELLED', 'EXPIRED')
  OR NEW."end_date" <= NEW."start_date"
  OR (NEW."status" = 'ACTIVE' AND (NEW."approved_by" IS NULL OR NEW."approved_at" IS NULL))
  OR (NEW."status" = 'SUSPENDED' AND NEW."suspension_reason" IS NULL)
  OR (NEW."status" = 'CANCELLED' AND NEW."cancellation_reason" IS NULL)
BEGIN SELECT RAISE(ABORT, 'invalid transportation subscription'); END;

CREATE TRIGGER "transportation_subscriptions_no_delete"
BEFORE DELETE ON "transportation_subscriptions"
BEGIN SELECT RAISE(ABORT, 'transportation subscriptions cannot be deleted'); END;

CREATE TRIGGER "transportation_subscription_history_no_update"
BEFORE UPDATE ON "transportation_subscription_history"
BEGIN SELECT RAISE(ABORT, 'transportation subscription history is immutable'); END;

CREATE TRIGGER "transportation_subscription_history_no_delete"
BEFORE DELETE ON "transportation_subscription_history"
BEGIN SELECT RAISE(ABORT, 'transportation subscription history cannot be deleted'); END;

CREATE TRIGGER "transportation_trips_validate_insert"
BEFORE INSERT ON "transportation_trips"
WHEN NEW."service_period" NOT IN ('MORNING', 'AFTERNOON')
  OR NEW."status" NOT IN ('PLANNED', 'READY', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'INTERRUPTED')
  OR NEW."scheduled_end" <= NEW."scheduled_start"
  OR (NEW."actual_start" IS NOT NULL AND NEW."actual_end" IS NOT NULL AND NEW."actual_end" < NEW."actual_start")
BEGIN SELECT RAISE(ABORT, 'invalid transportation trip'); END;

CREATE TRIGGER "transportation_trips_validate_update"
BEFORE UPDATE ON "transportation_trips"
WHEN NEW."service_period" NOT IN ('MORNING', 'AFTERNOON')
  OR NEW."status" NOT IN ('PLANNED', 'READY', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'INTERRUPTED')
  OR NEW."scheduled_end" <= NEW."scheduled_start"
  OR (NEW."actual_start" IS NOT NULL AND NEW."actual_end" IS NOT NULL AND NEW."actual_end" < NEW."actual_start")
  OR (NEW."status" = 'CANCELLED' AND NEW."cancellation_reason" IS NULL)
BEGIN SELECT RAISE(ABORT, 'invalid transportation trip'); END;

CREATE TRIGGER "transportation_trips_no_delete"
BEFORE DELETE ON "transportation_trips"
BEGIN SELECT RAISE(ABORT, 'completed and historical trips cannot be deleted'); END;

CREATE TRIGGER "transportation_trip_stops_no_update"
BEFORE UPDATE ON "transportation_trip_stops"
BEGIN SELECT RAISE(ABORT, 'trip stop snapshots are immutable'); END;

CREATE TRIGGER "transportation_trip_stops_no_delete"
BEFORE DELETE ON "transportation_trip_stops"
BEGIN SELECT RAISE(ABORT, 'trip stop snapshots cannot be deleted'); END;

CREATE TRIGGER "transportation_trip_students_validate_insert"
BEFORE INSERT ON "transportation_trip_students"
WHEN NEW."status" NOT IN ('EXPECTED', 'BOARDED', 'DROPPED_OFF', 'NOT_BOARDED', 'ABSENT', 'ALTERNATIVE_ARRANGEMENT', 'EXCEPTION')
  OR (NEW."status" = 'BOARDED' AND NEW."boarded_at" IS NULL)
  OR (NEW."status" = 'DROPPED_OFF' AND (NEW."boarded_at" IS NULL OR NEW."dropped_off_at" IS NULL))
  OR (NEW."status" IN ('NOT_BOARDED', 'ABSENT', 'ALTERNATIVE_ARRANGEMENT') AND NEW."dropped_off_at" IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'invalid trip student movement'); END;

CREATE TRIGGER "transportation_trip_students_validate_update"
BEFORE UPDATE ON "transportation_trip_students"
WHEN NEW."status" NOT IN ('EXPECTED', 'BOARDED', 'DROPPED_OFF', 'NOT_BOARDED', 'ABSENT', 'ALTERNATIVE_ARRANGEMENT', 'EXCEPTION')
  OR (NEW."status" = 'BOARDED' AND NEW."boarded_at" IS NULL)
  OR (NEW."status" = 'DROPPED_OFF' AND (NEW."boarded_at" IS NULL OR NEW."dropped_off_at" IS NULL))
  OR (NEW."status" IN ('NOT_BOARDED', 'ABSENT', 'ALTERNATIVE_ARRANGEMENT') AND NEW."dropped_off_at" IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'invalid trip student movement'); END;

CREATE TRIGGER "transportation_trip_students_no_delete"
BEFORE DELETE ON "transportation_trip_students"
BEGIN SELECT RAISE(ABORT, 'trip student records cannot be deleted'); END;

CREATE TRIGGER "transportation_movement_events_validate_insert"
BEFORE INSERT ON "transportation_movement_events"
WHEN NEW."event_type" NOT IN ('EXPECTED', 'BOARDED', 'NOT_BOARDED', 'DROPPED_OFF', 'ABSENT', 'ALTERNATIVE_ARRANGEMENT', 'EXCEPTION')
BEGIN SELECT RAISE(ABORT, 'invalid transportation movement event'); END;

CREATE TRIGGER "transportation_movement_events_no_update"
BEFORE UPDATE ON "transportation_movement_events"
BEGIN SELECT RAISE(ABORT, 'transportation movement events are immutable'); END;

CREATE TRIGGER "transportation_movement_events_no_delete"
BEFORE DELETE ON "transportation_movement_events"
BEGIN SELECT RAISE(ABORT, 'transportation movement events cannot be deleted'); END;

CREATE TRIGGER "transportation_incidents_validate_insert"
BEFORE INSERT ON "transportation_incidents"
WHEN NEW."type" NOT IN ('STUDENT_NOT_PRESENT', 'MISSED_STOP', 'UNAUTHORIZED_PICKUP_CHANGE', 'VEHICLE_BREAKDOWN', 'DRIVER_REPLACEMENT', 'ROUTE_DISRUPTION', 'STUDENT_ILLNESS_OR_INJURY', 'GUARDIAN_NOTIFICATION', 'OTHER')
  OR NEW."status" NOT IN ('OPEN', 'ESCALATED', 'UNDER_REVIEW', 'RESOLVED', 'CLOSED')
  OR NEW."severity" NOT IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')
BEGIN SELECT RAISE(ABORT, 'invalid transportation incident'); END;

CREATE TRIGGER "transportation_incidents_validate_update"
BEFORE UPDATE ON "transportation_incidents"
WHEN NEW."type" NOT IN ('STUDENT_NOT_PRESENT', 'MISSED_STOP', 'UNAUTHORIZED_PICKUP_CHANGE', 'VEHICLE_BREAKDOWN', 'DRIVER_REPLACEMENT', 'ROUTE_DISRUPTION', 'STUDENT_ILLNESS_OR_INJURY', 'GUARDIAN_NOTIFICATION', 'OTHER')
  OR NEW."status" NOT IN ('OPEN', 'ESCALATED', 'UNDER_REVIEW', 'RESOLVED', 'CLOSED')
  OR NEW."severity" NOT IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')
  OR (NEW."status" IN ('RESOLVED', 'CLOSED') AND (NEW."resolution" IS NULL OR NEW."reviewer_id" IS NULL OR NEW."resolved_at" IS NULL))
BEGIN SELECT RAISE(ABORT, 'invalid transportation incident'); END;

CREATE TRIGGER "transportation_incidents_no_delete"
BEFORE DELETE ON "transportation_incidents"
BEGIN SELECT RAISE(ABORT, 'transportation incidents cannot be deleted'); END;

CREATE TRIGGER "transportation_incident_history_no_update"
BEFORE UPDATE ON "transportation_incident_history"
BEGIN SELECT RAISE(ABORT, 'transportation incident history is immutable'); END;

CREATE TRIGGER "transportation_incident_history_no_delete"
BEFORE DELETE ON "transportation_incident_history"
BEGIN SELECT RAISE(ABORT, 'transportation incident history cannot be deleted'); END;

CREATE TRIGGER "transportation_charges_validate_insert"
BEFORE INSERT ON "transportation_charges"
WHEN NEW."status" NOT IN ('PENDING_APPROVAL', 'INVOICED', 'REJECTED', 'FAILED')
  OR NEW."amount_minor" <= 0
  OR length(NEW."currency_code") <> 3
BEGIN SELECT RAISE(ABORT, 'invalid transportation charge'); END;

CREATE TRIGGER "transportation_charges_validate_update"
BEFORE UPDATE ON "transportation_charges"
WHEN NEW."status" NOT IN ('PENDING_APPROVAL', 'INVOICED', 'REJECTED', 'FAILED')
  OR NEW."amount_minor" <= 0
  OR length(NEW."currency_code") <> 3
  OR NEW."amount_minor" <> OLD."amount_minor"
  OR NEW."currency_code" <> OLD."currency_code"
  OR NEW."subscription_id" <> OLD."subscription_id"
  OR NEW."period_key" <> OLD."period_key"
  OR NEW."billing_cycle" <> OLD."billing_cycle"
BEGIN SELECT RAISE(ABORT, 'invalid or immutable transportation charge fields'); END;

CREATE TRIGGER "transportation_charges_no_delete"
BEFORE DELETE ON "transportation_charges"
BEGIN SELECT RAISE(ABORT, 'transportation charges cannot be deleted'); END;

-- Transportation permissions. Existing installations may use ADMIN or administrator as the
-- system administrator role code, so both are granted.
INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description") VALUES ('perm-transportation-dashboard-view', 'transportation.dashboard.view', 'transportation.dashboard', 'view', 'branch', 'View transportation dashboard', 'عرض لوحة النقل', 'View the branch transportation overview.');
INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description") VALUES ('perm-transportation-settings-manage', 'transportation.settings.manage', 'transportation.settings', 'manage', 'branch', 'Manage transportation settings', 'إدارة إعدادات النقل', 'Configure service days, periods, eligibility, approval, and reconciliation policies.');
INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description") VALUES ('perm-transportation-vehicles-view', 'transportation.vehicles.view', 'transportation.vehicles', 'view', 'branch', 'View transportation vehicles', 'عرض مركبات النقل', 'View the branch fleet registry and vehicle status.');
INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description") VALUES ('perm-transportation-vehicles-manage', 'transportation.vehicles.manage', 'transportation.vehicles', 'manage', 'branch', 'Manage transportation vehicles', 'إدارة مركبات النقل', 'Register vehicles, change status, add documents, and record maintenance.');
INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description") VALUES ('perm-transportation-staff-view', 'transportation.staff.view', 'transportation.staff', 'view', 'branch', 'View transportation staff', 'عرض موظفي النقل', 'View drivers and supervisors assigned to the branch.');
INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description") VALUES ('perm-transportation-staff-manage', 'transportation.staff.manage', 'transportation.staff', 'manage', 'branch', 'Manage transportation staff', 'إدارة موظفي النقل', 'Register drivers and supervisors and record vehicle assignments.');
INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description") VALUES ('perm-transportation-routes-view', 'transportation.routes.view', 'transportation.routes', 'view', 'branch', 'View transportation routes', 'عرض مسارات النقل', 'View routes, stops, and route assignments.');
INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description") VALUES ('perm-transportation-routes-manage', 'transportation.routes.manage', 'transportation.routes', 'manage', 'branch', 'Manage transportation routes', 'إدارة مسارات النقل', 'Create routes and manage ordered stops and assignments.');
INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description") VALUES ('perm-transportation-subscriptions-view', 'transportation.subscriptions.view', 'transportation.subscriptions', 'view', 'branch', 'View transportation subscriptions', 'عرض اشتراكات النقل', 'View student transportation subscriptions.');
INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description") VALUES ('perm-transportation-subscriptions-manage', 'transportation.subscriptions.manage', 'transportation.subscriptions', 'manage', 'branch', 'Manage transportation subscriptions', 'إدارة اشتراكات النقل', 'Register, change, suspend, or cancel student transportation subscriptions.');
INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description") VALUES ('perm-transportation-subscriptions-approve', 'transportation.subscriptions.approve', 'transportation.subscriptions', 'approve', 'branch', 'Approve transportation subscriptions', 'اعتماد اشتراكات النقل', 'Approve pending student transportation subscriptions.');
INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description") VALUES ('perm-transportation-trips-view', 'transportation.trips.view', 'transportation.trips', 'view', 'branch', 'View transportation trips', 'عرض رحلات النقل', 'View planned and historical trips and reconciliation status.');
INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description") VALUES ('perm-transportation-trips-manage', 'transportation.trips.manage', 'transportation.trips', 'manage', 'branch', 'Manage transportation trips', 'إدارة رحلات النقل', 'Create, start, complete, interrupt, or cancel trips.');
INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description") VALUES ('perm-transportation-movements-record', 'transportation.movements.record', 'transportation.movements', 'create', 'branch', 'Record student boarding and drop-off', 'تسجيل صعود ونزول الطلاب', 'Record trip-level student movement events.');
INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description") VALUES ('perm-transportation-incidents-view', 'transportation.incidents.view', 'transportation.incidents', 'view', 'branch', 'View transportation incidents', 'عرض حوادث النقل', 'View transportation safety incidents.');
INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description") VALUES ('perm-transportation-incidents-manage', 'transportation.incidents.manage', 'transportation.incidents', 'manage', 'branch', 'Manage transportation incidents', 'إدارة حوادث النقل', 'Report and update transportation incidents.');
INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description") VALUES ('perm-transportation-incidents-review', 'transportation.incidents.review', 'transportation.incidents', 'approve', 'branch', 'Review transportation incidents', 'مراجعة حوادث النقل', 'Resolve or close transportation incidents with a documented reviewer.');
INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description") VALUES ('perm-transportation-maintenance-view', 'transportation.maintenance.view', 'transportation.maintenance', 'view', 'branch', 'View vehicle maintenance', 'عرض صيانة المركبات', 'View preventive maintenance, repairs, and inspections.');
INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description") VALUES ('perm-transportation-maintenance-manage', 'transportation.maintenance.manage', 'transportation.maintenance', 'manage', 'branch', 'Manage vehicle maintenance', 'إدارة صيانة المركبات', 'Record maintenance and vehicle unavailability periods.');
INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description") VALUES ('perm-transportation-reports-view', 'transportation.reports.view', 'transportation.reports', 'view', 'branch', 'View transportation reports', 'عرض تقارير النقل', 'View fleet, route, trip, movement, incident, and fee reports.');
INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description") VALUES ('perm-transportation-reports-export', 'transportation.reports.export', 'transportation.reports', 'export', 'branch', 'Export transportation reports', 'تصدير تقارير النقل', 'Export transportation reports to CSV.');
INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description") VALUES ('perm-transportation-finance-manage', 'transportation.finance.manage', 'transportation.finance', 'manage', 'branch', 'Manage transportation fees', 'إدارة رسوم النقل', 'Create fee rules and approve transportation charges for finance invoicing.');
INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description") VALUES ('perm-transportation-portal-view', 'transportation.portal.view', 'transportation.portal', 'view', 'branch', 'View linked student transportation', 'عرض نقل الطلاب المرتبطين', 'Read-only transportation access for explicitly linked guardians and students.');

INSERT OR IGNORE INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
CROSS JOIN "permissions" p
WHERE r."code" IN ('ADMIN', 'administrator')
  AND p."code" LIKE 'transportation.%';

-- Compatibility grant: Task 015 used the ADMIN role code in its migration while bootstrap uses
-- administrator. This additive grant restores the intended default-admin access without changing
-- any existing role or permission row.
INSERT OR IGNORE INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
CROSS JOIN "permissions" p
WHERE r."code" IN ('ADMIN', 'administrator')
  AND p."code" LIKE 'library.%';
