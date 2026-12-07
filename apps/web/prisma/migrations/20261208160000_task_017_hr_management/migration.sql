-- CreateTable
CREATE TABLE "hr_settings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "employee_number_prefix" TEXT NOT NULL DEFAULT 'EMP',
    "employee_number_padding" INTEGER NOT NULL DEFAULT 4,
    "contract_expiry_alert_days" INTEGER NOT NULL DEFAULT 30,
    "probation_default_days" INTEGER NOT NULL DEFAULT 90,
    "default_work_schedule_id" TEXT,
    "allow_employee_self_service" BOOLEAN NOT NULL DEFAULT true,
    "require_leave_approval" BOOLEAN NOT NULL DEFAULT true,
    "allow_partial_day_leave" BOOLEAN NOT NULL DEFAULT true,
    "attendance_requires_approval" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "hr_settings_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_settings_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_settings_organization_id_branch_id_default_work_schedule_id_fkey" FOREIGN KEY ("organization_id", "branch_id", "default_work_schedule_id") REFERENCES "hr_work_schedules" ("organization_id", "branch_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_departments" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "unit_type" TEXT NOT NULL DEFAULT 'DEPARTMENT',
    "parent_id" TEXT,
    "manager_employee_id" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "hr_departments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_departments_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_departments_organization_id_branch_id_parent_id_fkey" FOREIGN KEY ("organization_id", "branch_id", "parent_id") REFERENCES "hr_departments" ("organization_id", "branch_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_job_grades" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "level" INTEGER NOT NULL,
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "hr_job_grades_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_job_titles" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "job_grade_id" TEXT,
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "hr_job_titles_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_job_titles_organization_id_job_grade_id_fkey" FOREIGN KEY ("organization_id", "job_grade_id") REFERENCES "hr_job_grades" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_employment_types" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "is_teaching" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "hr_employment_types_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_contract_types" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "hr_contract_types_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_employment_statuses" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'ACTIVE',
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "hr_employment_statuses_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_work_schedules" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "working_days" TEXT NOT NULL DEFAULT '1,2,3,4,5',
    "start_time" TEXT NOT NULL,
    "end_time" TEXT NOT NULL,
    "break_minutes" INTEGER NOT NULL DEFAULT 0,
    "grace_minutes" INTEGER NOT NULL DEFAULT 0,
    "required_minutes_per_day" INTEGER,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "hr_work_schedules_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_work_schedules_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_leave_types" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'OTHER',
    "requires_document" BOOLEAN NOT NULL DEFAULT false,
    "allow_partial_day" BOOLEAN NOT NULL DEFAULT true,
    "is_paid" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "hr_leave_types_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_leave_types_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_leave_policies" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "leave_type_id" TEXT NOT NULL,
    "employment_type_id" TEXT,
    "employment_type_key" TEXT NOT NULL DEFAULT 'ALL',
    "entitlement_days" INTEGER NOT NULL DEFAULT 0,
    "accrual_period" TEXT NOT NULL DEFAULT 'NONE',
    "max_carry_over_days" INTEGER NOT NULL DEFAULT 0,
    "min_notice_days" INTEGER NOT NULL DEFAULT 0,
    "max_consecutive_days" INTEGER,
    "requires_document" BOOLEAN NOT NULL DEFAULT false,
    "effective_from" DATETIME,
    "effective_to" DATETIME,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "hr_leave_policies_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_leave_policies_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_leave_policies_organization_id_leave_type_id_fkey" FOREIGN KEY ("organization_id", "leave_type_id") REFERENCES "hr_leave_types" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_leave_policies_organization_id_employment_type_id_fkey" FOREIGN KEY ("organization_id", "employment_type_id") REFERENCES "hr_employment_types" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_document_categories" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "is_confidential" BOOLEAN NOT NULL DEFAULT false,
    "requires_expiry" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "hr_document_categories_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_request_types" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "requires_approval" BOOLEAN NOT NULL DEFAULT true,
    "requires_salary_data" BOOLEAN NOT NULL DEFAULT false,
    "template_en" TEXT,
    "template_ar" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "hr_request_types_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_employees" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "employee_number" TEXT NOT NULL,
    "user_id" TEXT,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "date_of_birth" DATETIME,
    "gender" TEXT,
    "personal_email" TEXT,
    "work_email" TEXT,
    "phone" TEXT,
    "address_en" TEXT,
    "address_ar" TEXT,
    "emergency_contact_name" TEXT,
    "emergency_contact_phone" TEXT,
    "emergency_contact_relation" TEXT,
    "department_id" TEXT,
    "job_title_id" TEXT,
    "job_grade_id" TEXT,
    "employment_type_id" TEXT,
    "employment_status_id" TEXT NOT NULL,
    "hire_date" DATETIME NOT NULL,
    "probation_end_date" DATETIME,
    "contract_start_date" DATETIME,
    "contract_end_date" DATETIME,
    "reporting_manager_id" TEXT,
    "work_location" TEXT,
    "work_schedule_id" TEXT,
    "qualifications_summary" TEXT,
    "certifications_summary" TEXT,
    "teaching_specializations" TEXT,
    "years_experience" INTEGER,
    "previous_employment" TEXT,
    "skills" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "hr_employees_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_employees_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_employees_organization_id_user_id_fkey" FOREIGN KEY ("organization_id", "user_id") REFERENCES "users" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_employees_organization_id_department_id_fkey" FOREIGN KEY ("organization_id", "department_id") REFERENCES "hr_departments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_employees_organization_id_job_title_id_fkey" FOREIGN KEY ("organization_id", "job_title_id") REFERENCES "hr_job_titles" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_employees_organization_id_job_grade_id_fkey" FOREIGN KEY ("organization_id", "job_grade_id") REFERENCES "hr_job_grades" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_employees_organization_id_employment_type_id_fkey" FOREIGN KEY ("organization_id", "employment_type_id") REFERENCES "hr_employment_types" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_employees_organization_id_employment_status_id_fkey" FOREIGN KEY ("organization_id", "employment_status_id") REFERENCES "hr_employment_statuses" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_employees_organization_id_work_schedule_id_fkey" FOREIGN KEY ("organization_id", "work_schedule_id") REFERENCES "hr_work_schedules" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_employees_organization_id_reporting_manager_id_fkey" FOREIGN KEY ("organization_id", "reporting_manager_id") REFERENCES "hr_employees" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_employee_status_history" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "from_status_id" TEXT,
    "to_status_id" TEXT NOT NULL,
    "effective_date" DATETIME NOT NULL,
    "reason" TEXT,
    "changed_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "hr_employee_status_history_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_employee_status_history_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_employee_status_history_organization_id_employee_id_fkey" FOREIGN KEY ("organization_id", "employee_id") REFERENCES "hr_employees" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_employee_status_history_organization_id_from_status_id_fkey" FOREIGN KEY ("organization_id", "from_status_id") REFERENCES "hr_employment_statuses" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_employee_status_history_organization_id_to_status_id_fkey" FOREIGN KEY ("organization_id", "to_status_id") REFERENCES "hr_employment_statuses" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_employment_assignments" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "department_id" TEXT,
    "job_title_id" TEXT,
    "job_grade_id" TEXT,
    "reporting_manager_id" TEXT,
    "work_location" TEXT,
    "assignment_type" TEXT NOT NULL,
    "is_primary" BOOLEAN NOT NULL DEFAULT true,
    "effective_from" DATETIME NOT NULL,
    "effective_to" DATETIME,
    "reason" TEXT NOT NULL,
    "approved_by" TEXT,
    "created_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "hr_employment_assignments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_employment_assignments_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_employment_assignments_organization_id_employee_id_fkey" FOREIGN KEY ("organization_id", "employee_id") REFERENCES "hr_employees" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_employment_assignments_organization_id_department_id_fkey" FOREIGN KEY ("organization_id", "department_id") REFERENCES "hr_departments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_employment_assignments_organization_id_job_title_id_fkey" FOREIGN KEY ("organization_id", "job_title_id") REFERENCES "hr_job_titles" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_employment_assignments_organization_id_job_grade_id_fkey" FOREIGN KEY ("organization_id", "job_grade_id") REFERENCES "hr_job_grades" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_employee_qualifications" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "degree" TEXT NOT NULL,
    "institution" TEXT NOT NULL,
    "field_of_study" TEXT,
    "start_year" INTEGER,
    "end_year" INTEGER,
    "grade" TEXT,
    "attachment_id" TEXT,
    "notes" TEXT,
    "created_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "hr_employee_qualifications_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_employee_qualifications_organization_id_employee_id_fkey" FOREIGN KEY ("organization_id", "employee_id") REFERENCES "hr_employees" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_employee_qualifications_organization_id_attachment_id_fkey" FOREIGN KEY ("organization_id", "attachment_id") REFERENCES "attachments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_employee_certifications" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "issuer" TEXT NOT NULL,
    "reference_number" TEXT,
    "issued_at" DATETIME,
    "expires_at" DATETIME,
    "attachment_id" TEXT,
    "notes" TEXT,
    "created_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "hr_employee_certifications_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_employee_certifications_organization_id_employee_id_fkey" FOREIGN KEY ("organization_id", "employee_id") REFERENCES "hr_employees" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_employee_certifications_organization_id_attachment_id_fkey" FOREIGN KEY ("organization_id", "attachment_id") REFERENCES "attachments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_employee_skills" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "skill" TEXT NOT NULL,
    "proficiency" TEXT NOT NULL DEFAULT 'INTERMEDIATE',
    "notes" TEXT,
    "created_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "hr_employee_skills_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_employee_skills_organization_id_employee_id_fkey" FOREIGN KEY ("organization_id", "employee_id") REFERENCES "hr_employees" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_employee_notes" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "note" TEXT NOT NULL,
    "is_confidential" BOOLEAN NOT NULL DEFAULT false,
    "created_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "hr_employee_notes_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_employee_notes_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_employee_notes_organization_id_employee_id_fkey" FOREIGN KEY ("organization_id", "employee_id") REFERENCES "hr_employees" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_contracts" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "contract_number" TEXT NOT NULL,
    "contract_type_id" TEXT NOT NULL,
    "job_title_id" TEXT,
    "department_id" TEXT,
    "start_date" DATETIME NOT NULL,
    "end_date" DATETIME,
    "working_hours_per_week" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "previous_contract_id" TEXT,
    "notes" TEXT,
    "approved_by" TEXT,
    "approved_at" DATETIME,
    "terminated_at" DATETIME,
    "termination_reason" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "hr_contracts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_contracts_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_contracts_organization_id_employee_id_fkey" FOREIGN KEY ("organization_id", "employee_id") REFERENCES "hr_employees" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_contracts_organization_id_contract_type_id_fkey" FOREIGN KEY ("organization_id", "contract_type_id") REFERENCES "hr_contract_types" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_contracts_organization_id_job_title_id_fkey" FOREIGN KEY ("organization_id", "job_title_id") REFERENCES "hr_job_titles" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_contracts_organization_id_department_id_fkey" FOREIGN KEY ("organization_id", "department_id") REFERENCES "hr_departments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_contracts_organization_id_previous_contract_id_fkey" FOREIGN KEY ("organization_id", "previous_contract_id") REFERENCES "hr_contracts" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_contract_documents" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "contract_id" TEXT NOT NULL,
    "attachment_id" TEXT NOT NULL,
    "document_type" TEXT NOT NULL,
    "uploaded_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "hr_contract_documents_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_contract_documents_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_contract_documents_organization_id_contract_id_fkey" FOREIGN KEY ("organization_id", "contract_id") REFERENCES "hr_contracts" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_contract_documents_organization_id_attachment_id_fkey" FOREIGN KEY ("organization_id", "attachment_id") REFERENCES "attachments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_employee_documents" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "attachment_id" TEXT NOT NULL,
    "category_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "expires_at" DATETIME,
    "is_confidential" BOOLEAN NOT NULL DEFAULT false,
    "uploaded_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "hr_employee_documents_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_employee_documents_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_employee_documents_organization_id_employee_id_fkey" FOREIGN KEY ("organization_id", "employee_id") REFERENCES "hr_employees" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_employee_documents_organization_id_attachment_id_fkey" FOREIGN KEY ("organization_id", "attachment_id") REFERENCES "attachments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_employee_documents_organization_id_category_id_fkey" FOREIGN KEY ("organization_id", "category_id") REFERENCES "hr_document_categories" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_document_access_logs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "document_id" TEXT,
    "actor_id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "hr_document_access_logs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_document_access_logs_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_document_access_logs_organization_id_employee_id_fkey" FOREIGN KEY ("organization_id", "employee_id") REFERENCES "hr_employees" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_document_access_logs_organization_id_document_id_fkey" FOREIGN KEY ("organization_id", "document_id") REFERENCES "hr_employee_documents" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_staff_attendance" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "attendance_date" DATETIME NOT NULL,
    "work_schedule_id" TEXT,
    "check_in_at" DATETIME,
    "check_out_at" DATETIME,
    "status" TEXT NOT NULL DEFAULT 'PRESENT',
    "late_minutes" INTEGER NOT NULL DEFAULT 0,
    "early_departure_minutes" INTEGER NOT NULL DEFAULT 0,
    "overtime_minutes" INTEGER NOT NULL DEFAULT 0,
    "source" TEXT NOT NULL DEFAULT 'MANUAL',
    "notes" TEXT,
    "recorded_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "hr_staff_attendance_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_staff_attendance_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_staff_attendance_organization_id_employee_id_fkey" FOREIGN KEY ("organization_id", "employee_id") REFERENCES "hr_employees" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_staff_attendance_organization_id_work_schedule_id_fkey" FOREIGN KEY ("organization_id", "work_schedule_id") REFERENCES "hr_work_schedules" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_attendance_corrections" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "attendance_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "requested_check_in_at" DATETIME,
    "requested_check_out_at" DATETIME,
    "requested_status" TEXT,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SUBMITTED',
    "requested_by" TEXT NOT NULL,
    "reviewed_by" TEXT,
    "reviewed_at" DATETIME,
    "review_notes" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "hr_attendance_corrections_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_attendance_corrections_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_attendance_corrections_organization_id_attendance_id_fkey" FOREIGN KEY ("organization_id", "attendance_id") REFERENCES "hr_staff_attendance" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_attendance_corrections_organization_id_employee_id_fkey" FOREIGN KEY ("organization_id", "employee_id") REFERENCES "hr_employees" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_leave_balances" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "leave_type_id" TEXT NOT NULL,
    "period_key" TEXT NOT NULL,
    "entitled_days" INTEGER NOT NULL DEFAULT 0,
    "accrued_days" INTEGER NOT NULL DEFAULT 0,
    "carried_over_days" INTEGER NOT NULL DEFAULT 0,
    "used_days" INTEGER NOT NULL DEFAULT 0,
    "pending_days" INTEGER NOT NULL DEFAULT 0,
    "adjustment_days" INTEGER NOT NULL DEFAULT 0,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "hr_leave_balances_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_leave_balances_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_leave_balances_organization_id_employee_id_fkey" FOREIGN KEY ("organization_id", "employee_id") REFERENCES "hr_employees" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_leave_balances_organization_id_leave_type_id_fkey" FOREIGN KEY ("organization_id", "leave_type_id") REFERENCES "hr_leave_types" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_leave_requests" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "leave_type_id" TEXT NOT NULL,
    "start_date" DATETIME NOT NULL,
    "end_date" DATETIME NOT NULL,
    "is_partial_day" BOOLEAN NOT NULL DEFAULT false,
    "start_time" TEXT,
    "end_time" TEXT,
    "days" INTEGER NOT NULL DEFAULT 1,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "submitted_by" TEXT,
    "reviewed_by" TEXT,
    "reviewed_at" DATETIME,
    "rejection_reason" TEXT,
    "cancelled_at" DATETIME,
    "return_to_work_date" DATETIME,
    "attachment_id" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "hr_leave_requests_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_leave_requests_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_leave_requests_organization_id_employee_id_fkey" FOREIGN KEY ("organization_id", "employee_id") REFERENCES "hr_employees" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_leave_requests_organization_id_leave_type_id_fkey" FOREIGN KEY ("organization_id", "leave_type_id") REFERENCES "hr_leave_types" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_leave_requests_organization_id_attachment_id_fkey" FOREIGN KEY ("organization_id", "attachment_id") REFERENCES "attachments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_leave_request_history" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "leave_request_id" TEXT NOT NULL,
    "from_status" TEXT,
    "to_status" TEXT NOT NULL,
    "reason" TEXT,
    "changed_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "hr_leave_request_history_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_leave_request_history_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_leave_request_history_organization_id_leave_request_id_fkey" FOREIGN KEY ("organization_id", "leave_request_id") REFERENCES "hr_leave_requests" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_permission_requests" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "request_type" TEXT NOT NULL,
    "request_date" DATETIME NOT NULL,
    "start_time" TEXT NOT NULL,
    "end_time" TEXT NOT NULL,
    "minutes" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SUBMITTED',
    "reviewed_by" TEXT,
    "reviewed_at" DATETIME,
    "rejection_reason" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "hr_permission_requests_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_permission_requests_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_permission_requests_organization_id_employee_id_fkey" FOREIGN KEY ("organization_id", "employee_id") REFERENCES "hr_employees" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_evaluation_periods" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "start_date" DATETIME NOT NULL,
    "end_date" DATETIME NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "hr_evaluation_periods_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_evaluation_periods_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_evaluation_templates" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "description" TEXT,
    "applies_to_teaching" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "hr_evaluation_templates_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_evaluation_templates_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_evaluation_criteria" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "template_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "description" TEXT,
    "max_score" INTEGER NOT NULL DEFAULT 5,
    "weight" INTEGER NOT NULL DEFAULT 1,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "hr_evaluation_criteria_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_evaluation_criteria_organization_id_template_id_fkey" FOREIGN KEY ("organization_id", "template_id") REFERENCES "hr_evaluation_templates" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_evaluations" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "period_id" TEXT NOT NULL,
    "template_id" TEXT NOT NULL,
    "reviewer_user_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "employee_comment" TEXT,
    "reviewer_comment" TEXT,
    "overall_score" INTEGER,
    "final_comment" TEXT,
    "approved_by" TEXT,
    "approved_at" DATETIME,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "hr_evaluations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_evaluations_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_evaluations_organization_id_employee_id_fkey" FOREIGN KEY ("organization_id", "employee_id") REFERENCES "hr_employees" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_evaluations_organization_id_period_id_fkey" FOREIGN KEY ("organization_id", "period_id") REFERENCES "hr_evaluation_periods" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_evaluations_organization_id_template_id_fkey" FOREIGN KEY ("organization_id", "template_id") REFERENCES "hr_evaluation_templates" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_evaluation_scores" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "evaluation_id" TEXT NOT NULL,
    "criterion_id" TEXT NOT NULL,
    "self_score" INTEGER,
    "reviewer_score" INTEGER,
    "comment" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "hr_evaluation_scores_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_evaluation_scores_organization_id_evaluation_id_fkey" FOREIGN KEY ("organization_id", "evaluation_id") REFERENCES "hr_evaluations" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_evaluation_scores_organization_id_criterion_id_fkey" FOREIGN KEY ("organization_id", "criterion_id") REFERENCES "hr_evaluation_criteria" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_training_courses" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "title_en" TEXT NOT NULL,
    "title_ar" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "start_date" DATETIME NOT NULL,
    "end_date" DATETIME,
    "duration_hours" INTEGER,
    "delivery_method" TEXT NOT NULL DEFAULT 'ONSITE',
    "location" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PLANNED',
    "description" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "hr_training_courses_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_training_courses_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_training_attendees" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "course_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "completion_status" TEXT NOT NULL DEFAULT 'REGISTERED',
    "certificate_reference" TEXT,
    "score" INTEGER,
    "feedback" TEXT,
    "attachment_id" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "hr_training_attendees_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_training_attendees_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_training_attendees_organization_id_course_id_fkey" FOREIGN KEY ("organization_id", "course_id") REFERENCES "hr_training_courses" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_training_attendees_organization_id_employee_id_fkey" FOREIGN KEY ("organization_id", "employee_id") REFERENCES "hr_employees" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_training_attendees_organization_id_attachment_id_fkey" FOREIGN KEY ("organization_id", "attachment_id") REFERENCES "attachments" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_training_plans" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "title_en" TEXT NOT NULL,
    "title_ar" TEXT NOT NULL,
    "description" TEXT,
    "target_date" DATETIME,
    "status" TEXT NOT NULL DEFAULT 'PLANNED',
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "hr_training_plans_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_training_plans_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_training_plans_organization_id_employee_id_fkey" FOREIGN KEY ("organization_id", "employee_id") REFERENCES "hr_employees" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_employee_requests" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "request_type_id" TEXT NOT NULL,
    "reference_number" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "details" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "reviewed_by" TEXT,
    "reviewed_at" DATETIME,
    "review_notes" TEXT,
    "completed_at" DATETIME,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "hr_employee_requests_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_employee_requests_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_employee_requests_organization_id_employee_id_fkey" FOREIGN KEY ("organization_id", "employee_id") REFERENCES "hr_employees" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_employee_requests_organization_id_request_type_id_fkey" FOREIGN KEY ("organization_id", "request_type_id") REFERENCES "hr_request_types" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_employee_request_history" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "request_id" TEXT NOT NULL,
    "from_status" TEXT,
    "to_status" TEXT NOT NULL,
    "reason" TEXT,
    "changed_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "hr_employee_request_history_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_employee_request_history_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_employee_request_history_organization_id_request_id_fkey" FOREIGN KEY ("organization_id", "request_id") REFERENCES "hr_employee_requests" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_letters" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "request_id" TEXT,
    "employee_id" TEXT NOT NULL,
    "letter_type_code" TEXT NOT NULL,
    "reference_number" TEXT NOT NULL,
    "language" TEXT NOT NULL DEFAULT 'ar',
    "content_snapshot" TEXT NOT NULL,
    "issued_by" TEXT NOT NULL,
    "issued_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" TEXT NOT NULL DEFAULT 'ISSUED',
    "reprint_count" INTEGER NOT NULL DEFAULT 0,
    "cancelled_reason" TEXT,
    "superseded_by_id" TEXT,
    "created_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "hr_letters_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_letters_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_letters_organization_id_employee_id_fkey" FOREIGN KEY ("organization_id", "employee_id") REFERENCES "hr_employees" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_letters_organization_id_request_id_fkey" FOREIGN KEY ("organization_id", "request_id") REFERENCES "hr_employee_requests" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_letters_organization_id_superseded_by_id_fkey" FOREIGN KEY ("organization_id", "superseded_by_id") REFERENCES "hr_letters" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_letter_events" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "letter_id" TEXT NOT NULL,
    "event_type" TEXT NOT NULL,
    "actor_id" TEXT NOT NULL,
    "notes" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "hr_letter_events_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_letter_events_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_letter_events_organization_id_letter_id_fkey" FOREIGN KEY ("organization_id", "letter_id") REFERENCES "hr_letters" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_teacher_subjects" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "subject_id" TEXT NOT NULL,
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "created_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "hr_teacher_subjects_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_teacher_subjects_organization_id_employee_id_fkey" FOREIGN KEY ("organization_id", "employee_id") REFERENCES "hr_employees" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_teacher_subjects_organization_id_subject_id_fkey" FOREIGN KEY ("organization_id", "subject_id") REFERENCES "subjects" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_teacher_stages" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "stage_id" TEXT NOT NULL,
    "notes" TEXT,
    "created_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "hr_teacher_stages_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_teacher_stages_organization_id_employee_id_fkey" FOREIGN KEY ("organization_id", "employee_id") REFERENCES "hr_employees" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_teacher_stages_organization_id_stage_id_fkey" FOREIGN KEY ("organization_id", "stage_id") REFERENCES "educational_stages" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "hr_teacher_class_assignments" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "academic_year_id" TEXT NOT NULL,
    "grade_id" TEXT,
    "section_id" TEXT,
    "classroom_id" TEXT,
    "subject_id" TEXT,
    "role" TEXT NOT NULL DEFAULT 'TEACHER',
    "effective_from" DATETIME NOT NULL,
    "effective_to" DATETIME,
    "notes" TEXT,
    "assigned_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "hr_teacher_class_assignments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_teacher_class_assignments_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_teacher_class_assignments_organization_id_employee_id_fkey" FOREIGN KEY ("organization_id", "employee_id") REFERENCES "hr_employees" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_teacher_class_assignments_organization_id_academic_year_id_fkey" FOREIGN KEY ("organization_id", "academic_year_id") REFERENCES "academic_years" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_teacher_class_assignments_organization_id_grade_id_fkey" FOREIGN KEY ("organization_id", "grade_id") REFERENCES "grades" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_teacher_class_assignments_organization_id_section_id_fkey" FOREIGN KEY ("organization_id", "section_id") REFERENCES "sections" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_teacher_class_assignments_organization_id_branch_id_classroom_id_fkey" FOREIGN KEY ("organization_id", "branch_id", "classroom_id") REFERENCES "classrooms" ("organization_id", "branch_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "hr_teacher_class_assignments_organization_id_subject_id_fkey" FOREIGN KEY ("organization_id", "subject_id") REFERENCES "subjects" ("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_assessment_categories" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "display_order" INTEGER NOT NULL DEFAULT 0,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);
INSERT INTO "new_assessment_categories" ("code", "created_at", "created_by", "display_order", "id", "is_active", "name_ar", "name_en", "organization_id", "updated_at", "updated_by") SELECT "code", "created_at", "created_by", "display_order", "id", "is_active", "name_ar", "name_en", "organization_id", "updated_at", "updated_by" FROM "assessment_categories";
DROP TABLE "assessment_categories";
ALTER TABLE "new_assessment_categories" RENAME TO "assessment_categories";
CREATE INDEX "assessment_categories_organization_id_is_active_display_order_idx" ON "assessment_categories"("organization_id", "is_active", "display_order");
CREATE UNIQUE INDEX "assessment_categories_organization_id_code_key" ON "assessment_categories"("organization_id", "code");
CREATE UNIQUE INDEX "assessment_categories_organization_id_name_en_key" ON "assessment_categories"("organization_id", "name_en");
CREATE UNIQUE INDEX "assessment_categories_organization_id_name_ar_key" ON "assessment_categories"("organization_id", "name_ar");
CREATE UNIQUE INDEX "assessment_categories_organization_id_id_key" ON "assessment_categories"("organization_id", "id");
CREATE TABLE "new_exam_makeups" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "original_mark_id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "exam_id" TEXT NOT NULL,
    "exam_subject_id" TEXT NOT NULL,
    "makeup_exam_id" TEXT,
    "makeup_mark_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'REQUESTED',
    "reason" TEXT NOT NULL,
    "include_in_result" BOOLEAN NOT NULL DEFAULT false,
    "decided_by" TEXT,
    "decided_at" DATETIME,
    "completed_at" DATETIME,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);
INSERT INTO "new_exam_makeups" ("branch_id", "completed_at", "created_at", "created_by", "decided_at", "decided_by", "exam_id", "exam_subject_id", "id", "include_in_result", "makeup_exam_id", "makeup_mark_id", "organization_id", "original_mark_id", "reason", "status", "student_id", "updated_at", "updated_by") SELECT "branch_id", "completed_at", "created_at", "created_by", "decided_at", "decided_by", "exam_id", "exam_subject_id", "id", "include_in_result", "makeup_exam_id", "makeup_mark_id", "organization_id", "original_mark_id", "reason", "status", "student_id", "updated_at", "updated_by" FROM "exam_makeups";
DROP TABLE "exam_makeups";
ALTER TABLE "new_exam_makeups" RENAME TO "exam_makeups";
CREATE UNIQUE INDEX "exam_makeups_original_mark_id_key" ON "exam_makeups"("original_mark_id");
CREATE UNIQUE INDEX "exam_makeups_makeup_mark_id_key" ON "exam_makeups"("makeup_mark_id");
CREATE INDEX "exam_makeups_organization_id_branch_id_status_created_at_idx" ON "exam_makeups"("organization_id", "branch_id", "status", "created_at");
CREATE INDEX "exam_makeups_organization_id_student_id_created_at_idx" ON "exam_makeups"("organization_id", "student_id", "created_at");
CREATE UNIQUE INDEX "exam_makeups_organization_id_id_key" ON "exam_makeups"("organization_id", "id");
CREATE TABLE "new_exam_mark_registers" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "exam_id" TEXT NOT NULL,
    "exam_subject_id" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "version" INTEGER NOT NULL DEFAULT 1,
    "expected_count" INTEGER NOT NULL DEFAULT 0,
    "entered_count" INTEGER NOT NULL DEFAULT 0,
    "submitted_by" TEXT,
    "submitted_at" DATETIME,
    "reviewed_by" TEXT,
    "reviewed_at" DATETIME,
    "approved_by" TEXT,
    "approved_at" DATETIME,
    "returned_by" TEXT,
    "returned_at" DATETIME,
    "review_reason" TEXT,
    "locked_by" TEXT,
    "locked_at" DATETIME,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);
INSERT INTO "new_exam_mark_registers" ("approved_at", "approved_by", "branch_id", "created_at", "created_by", "entered_count", "exam_id", "exam_subject_id", "expected_count", "id", "locked_at", "locked_by", "organization_id", "returned_at", "returned_by", "review_reason", "reviewed_at", "reviewed_by", "status", "submitted_at", "submitted_by", "updated_at", "updated_by", "version") SELECT "approved_at", "approved_by", "branch_id", "created_at", "created_by", "entered_count", "exam_id", "exam_subject_id", "expected_count", "id", "locked_at", "locked_by", "organization_id", "returned_at", "returned_by", "review_reason", "reviewed_at", "reviewed_by", "status", "submitted_at", "submitted_by", "updated_at", "updated_by", "version" FROM "exam_mark_registers";
DROP TABLE "exam_mark_registers";
ALTER TABLE "new_exam_mark_registers" RENAME TO "exam_mark_registers";
CREATE INDEX "exam_mark_registers_organization_id_branch_id_status_updated_at_idx" ON "exam_mark_registers"("organization_id", "branch_id", "status", "updated_at");
CREATE INDEX "exam_mark_registers_organization_id_exam_id_status_idx" ON "exam_mark_registers"("organization_id", "exam_id", "status");
CREATE UNIQUE INDEX "exam_mark_registers_organization_id_exam_subject_id_key" ON "exam_mark_registers"("organization_id", "exam_subject_id");
CREATE UNIQUE INDEX "exam_mark_registers_organization_id_id_key" ON "exam_mark_registers"("organization_id", "id");
CREATE TABLE "new_exam_periods" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "academic_year_id" TEXT NOT NULL,
    "term_id" TEXT,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "starts_on" DATETIME NOT NULL,
    "ends_on" DATETIME NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "version" INTEGER NOT NULL DEFAULT 1,
    "published_by" TEXT,
    "published_at" DATETIME,
    "cancelled_by" TEXT,
    "cancelled_at" DATETIME,
    "cancel_reason" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);
INSERT INTO "new_exam_periods" ("academic_year_id", "branch_id", "cancel_reason", "cancelled_at", "cancelled_by", "code", "created_at", "created_by", "ends_on", "id", "name_ar", "name_en", "organization_id", "published_at", "published_by", "starts_on", "status", "term_id", "updated_at", "updated_by", "version") SELECT "academic_year_id", "branch_id", "cancel_reason", "cancelled_at", "cancelled_by", "code", "created_at", "created_by", "ends_on", "id", "name_ar", "name_en", "organization_id", "published_at", "published_by", "starts_on", "status", "term_id", "updated_at", "updated_by", "version" FROM "exam_periods";
DROP TABLE "exam_periods";
ALTER TABLE "new_exam_periods" RENAME TO "exam_periods";
CREATE INDEX "exam_periods_organization_id_branch_id_academic_year_id_status_idx" ON "exam_periods"("organization_id", "branch_id", "academic_year_id", "status");
CREATE INDEX "exam_periods_organization_id_branch_id_starts_on_ends_on_idx" ON "exam_periods"("organization_id", "branch_id", "starts_on", "ends_on");
CREATE UNIQUE INDEX "exam_periods_organization_id_branch_id_academic_year_id_code_key" ON "exam_periods"("organization_id", "branch_id", "academic_year_id", "code");
CREATE UNIQUE INDEX "exam_periods_organization_id_id_key" ON "exam_periods"("organization_id", "id");
CREATE TABLE "new_exam_subject_teachers" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "exam_subject_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "assigned_by" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_exam_subject_teachers" ("assigned_by", "created_at", "exam_subject_id", "id", "organization_id", "user_id") SELECT "assigned_by", "created_at", "exam_subject_id", "id", "organization_id", "user_id" FROM "exam_subject_teachers";
DROP TABLE "exam_subject_teachers";
ALTER TABLE "new_exam_subject_teachers" RENAME TO "exam_subject_teachers";
CREATE INDEX "exam_subject_teachers_organization_id_user_id_idx" ON "exam_subject_teachers"("organization_id", "user_id");
CREATE UNIQUE INDEX "exam_subject_teachers_organization_id_exam_subject_id_user_id_key" ON "exam_subject_teachers"("organization_id", "exam_subject_id", "user_id");
CREATE UNIQUE INDEX "exam_subject_teachers_organization_id_id_key" ON "exam_subject_teachers"("organization_id", "id");
CREATE TABLE "new_result_batch_students" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "batch_id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "total_score_centi" INTEGER NOT NULL DEFAULT 0,
    "total_max_centi" INTEGER NOT NULL DEFAULT 0,
    "percentage_basis_points" INTEGER,
    "grade_label_en" TEXT,
    "grade_label_ar" TEXT,
    "is_pass" BOOLEAN,
    "missing_component_count" INTEGER NOT NULL DEFAULT 0,
    "absent_component_count" INTEGER NOT NULL DEFAULT 0,
    "calculation_json" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_result_batch_students" ("absent_component_count", "batch_id", "calculation_json", "created_at", "grade_label_ar", "grade_label_en", "id", "is_pass", "missing_component_count", "organization_id", "percentage_basis_points", "student_id", "total_max_centi", "total_score_centi") SELECT "absent_component_count", "batch_id", "calculation_json", "created_at", "grade_label_ar", "grade_label_en", "id", "is_pass", "missing_component_count", "organization_id", "percentage_basis_points", "student_id", "total_max_centi", "total_score_centi" FROM "result_batch_students";
DROP TABLE "result_batch_students";
ALTER TABLE "new_result_batch_students" RENAME TO "result_batch_students";
CREATE INDEX "result_batch_students_organization_id_student_id_batch_id_idx" ON "result_batch_students"("organization_id", "student_id", "batch_id");
CREATE UNIQUE INDEX "result_batch_students_organization_id_batch_id_student_id_key" ON "result_batch_students"("organization_id", "batch_id", "student_id");
CREATE UNIQUE INDEX "result_batch_students_organization_id_id_key" ON "result_batch_students"("organization_id", "id");
CREATE TABLE "new_result_batch_subjects" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "batch_id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "subject_id" TEXT NOT NULL,
    "total_score_centi" INTEGER NOT NULL DEFAULT 0,
    "total_max_centi" INTEGER NOT NULL DEFAULT 0,
    "weighted_percentage_basis_points" INTEGER,
    "grade_label_en" TEXT,
    "grade_label_ar" TEXT,
    "is_pass" BOOLEAN,
    "missing_component_count" INTEGER NOT NULL DEFAULT 0,
    "absent_component_count" INTEGER NOT NULL DEFAULT 0,
    "calculation_json" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_result_batch_subjects" ("absent_component_count", "batch_id", "calculation_json", "created_at", "grade_label_ar", "grade_label_en", "id", "is_pass", "missing_component_count", "organization_id", "student_id", "subject_id", "total_max_centi", "total_score_centi", "weighted_percentage_basis_points") SELECT "absent_component_count", "batch_id", "calculation_json", "created_at", "grade_label_ar", "grade_label_en", "id", "is_pass", "missing_component_count", "organization_id", "student_id", "subject_id", "total_max_centi", "total_score_centi", "weighted_percentage_basis_points" FROM "result_batch_subjects";
DROP TABLE "result_batch_subjects";
ALTER TABLE "new_result_batch_subjects" RENAME TO "result_batch_subjects";
CREATE INDEX "result_batch_subjects_organization_id_student_id_batch_id_idx" ON "result_batch_subjects"("organization_id", "student_id", "batch_id");
CREATE UNIQUE INDEX "result_batch_subjects_organization_id_batch_id_student_id_subject_id_key" ON "result_batch_subjects"("organization_id", "batch_id", "student_id", "subject_id");
CREATE UNIQUE INDEX "result_batch_subjects_organization_id_id_key" ON "result_batch_subjects"("organization_id", "id");
CREATE TABLE "new_result_batches" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organization_id" TEXT NOT NULL,
    "branch_id" TEXT NOT NULL,
    "academic_year_id" TEXT NOT NULL,
    "term_id" TEXT,
    "section_id" TEXT NOT NULL,
    "exam_period_id" TEXT,
    "grading_scale_id" TEXT,
    "code" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "version" INTEGER NOT NULL DEFAULT 1,
    "subject_weighting" TEXT NOT NULL DEFAULT 'EQUAL',
    "calculated_by" TEXT,
    "calculated_at" DATETIME,
    "approved_by" TEXT,
    "approved_at" DATETIME,
    "published_by" TEXT,
    "published_at" DATETIME,
    "locked_by" TEXT,
    "locked_at" DATETIME,
    "revoked_by" TEXT,
    "revoked_at" DATETIME,
    "reason" TEXT,
    "supersedes_batch_id" TEXT,
    "superseded_by_batch_id" TEXT,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);
INSERT INTO "new_result_batches" ("academic_year_id", "approved_at", "approved_by", "branch_id", "calculated_at", "calculated_by", "code", "created_at", "created_by", "exam_period_id", "grading_scale_id", "id", "locked_at", "locked_by", "name_ar", "name_en", "organization_id", "published_at", "published_by", "reason", "revoked_at", "revoked_by", "section_id", "status", "subject_weighting", "superseded_by_batch_id", "supersedes_batch_id", "term_id", "updated_at", "updated_by", "version") SELECT "academic_year_id", "approved_at", "approved_by", "branch_id", "calculated_at", "calculated_by", "code", "created_at", "created_by", "exam_period_id", "grading_scale_id", "id", "locked_at", "locked_by", "name_ar", "name_en", "organization_id", "published_at", "published_by", "reason", "revoked_at", "revoked_by", "section_id", "status", "subject_weighting", "superseded_by_batch_id", "supersedes_batch_id", "term_id", "updated_at", "updated_by", "version" FROM "result_batches";
DROP TABLE "result_batches";
ALTER TABLE "new_result_batches" RENAME TO "result_batches";
CREATE INDEX "result_batches_organization_id_branch_id_academic_year_id_status_idx" ON "result_batches"("organization_id", "branch_id", "academic_year_id", "status");
CREATE INDEX "result_batches_organization_id_section_id_term_id_status_idx" ON "result_batches"("organization_id", "section_id", "term_id", "status");
CREATE UNIQUE INDEX "result_batches_organization_id_section_id_academic_year_id_term_id_code_key" ON "result_batches"("organization_id", "section_id", "academic_year_id", "term_id", "code");
CREATE UNIQUE INDEX "result_batches_organization_id_id_key" ON "result_batches"("organization_id", "id");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "hr_settings_organization_id_branch_id_idx" ON "hr_settings"("organization_id", "branch_id");

-- CreateIndex
CREATE UNIQUE INDEX "hr_settings_organization_id_branch_id_key" ON "hr_settings"("organization_id", "branch_id");

-- CreateIndex
CREATE UNIQUE INDEX "hr_settings_organization_id_id_key" ON "hr_settings"("organization_id", "id");

-- CreateIndex
CREATE INDEX "hr_departments_organization_id_branch_id_is_active_sort_order_idx" ON "hr_departments"("organization_id", "branch_id", "is_active", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "hr_departments_organization_id_branch_id_code_key" ON "hr_departments"("organization_id", "branch_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "hr_departments_organization_id_branch_id_id_key" ON "hr_departments"("organization_id", "branch_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "hr_departments_organization_id_id_key" ON "hr_departments"("organization_id", "id");

-- CreateIndex
CREATE INDEX "hr_job_grades_organization_id_is_active_level_idx" ON "hr_job_grades"("organization_id", "is_active", "level");

-- CreateIndex
CREATE UNIQUE INDEX "hr_job_grades_organization_id_code_key" ON "hr_job_grades"("organization_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "hr_job_grades_organization_id_id_key" ON "hr_job_grades"("organization_id", "id");

-- CreateIndex
CREATE INDEX "hr_job_titles_organization_id_is_active_idx" ON "hr_job_titles"("organization_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "hr_job_titles_organization_id_code_key" ON "hr_job_titles"("organization_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "hr_job_titles_organization_id_id_key" ON "hr_job_titles"("organization_id", "id");

-- CreateIndex
CREATE INDEX "hr_employment_types_organization_id_is_active_sort_order_idx" ON "hr_employment_types"("organization_id", "is_active", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "hr_employment_types_organization_id_code_key" ON "hr_employment_types"("organization_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "hr_employment_types_organization_id_id_key" ON "hr_employment_types"("organization_id", "id");

-- CreateIndex
CREATE INDEX "hr_contract_types_organization_id_is_active_sort_order_idx" ON "hr_contract_types"("organization_id", "is_active", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "hr_contract_types_organization_id_code_key" ON "hr_contract_types"("organization_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "hr_contract_types_organization_id_id_key" ON "hr_contract_types"("organization_id", "id");

-- CreateIndex
CREATE INDEX "hr_employment_statuses_organization_id_is_active_sort_order_idx" ON "hr_employment_statuses"("organization_id", "is_active", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "hr_employment_statuses_organization_id_code_key" ON "hr_employment_statuses"("organization_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "hr_employment_statuses_organization_id_id_key" ON "hr_employment_statuses"("organization_id", "id");

-- CreateIndex
CREATE INDEX "hr_work_schedules_organization_id_branch_id_is_active_idx" ON "hr_work_schedules"("organization_id", "branch_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "hr_work_schedules_organization_id_branch_id_code_key" ON "hr_work_schedules"("organization_id", "branch_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "hr_work_schedules_organization_id_branch_id_id_key" ON "hr_work_schedules"("organization_id", "branch_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "hr_work_schedules_organization_id_id_key" ON "hr_work_schedules"("organization_id", "id");

-- CreateIndex
CREATE INDEX "hr_leave_types_organization_id_branch_id_is_active_sort_order_idx" ON "hr_leave_types"("organization_id", "branch_id", "is_active", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "hr_leave_types_organization_id_branch_id_code_key" ON "hr_leave_types"("organization_id", "branch_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "hr_leave_types_organization_id_branch_id_id_key" ON "hr_leave_types"("organization_id", "branch_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "hr_leave_types_organization_id_id_key" ON "hr_leave_types"("organization_id", "id");

-- CreateIndex
CREATE INDEX "hr_leave_policies_organization_id_branch_id_leave_type_id_idx" ON "hr_leave_policies"("organization_id", "branch_id", "leave_type_id");

-- CreateIndex
CREATE UNIQUE INDEX "hr_leave_policies_organization_id_branch_id_leave_type_id_employment_type_key_key" ON "hr_leave_policies"("organization_id", "branch_id", "leave_type_id", "employment_type_key");

-- CreateIndex
CREATE UNIQUE INDEX "hr_leave_policies_organization_id_id_key" ON "hr_leave_policies"("organization_id", "id");

-- CreateIndex
CREATE INDEX "hr_document_categories_organization_id_is_active_sort_order_idx" ON "hr_document_categories"("organization_id", "is_active", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "hr_document_categories_organization_id_code_key" ON "hr_document_categories"("organization_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "hr_document_categories_organization_id_id_key" ON "hr_document_categories"("organization_id", "id");

-- CreateIndex
CREATE INDEX "hr_request_types_organization_id_is_active_sort_order_idx" ON "hr_request_types"("organization_id", "is_active", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "hr_request_types_organization_id_code_key" ON "hr_request_types"("organization_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "hr_request_types_organization_id_id_key" ON "hr_request_types"("organization_id", "id");

-- CreateIndex
CREATE INDEX "hr_employees_organization_id_branch_id_is_active_idx" ON "hr_employees"("organization_id", "branch_id", "is_active");

-- CreateIndex
CREATE INDEX "hr_employees_organization_id_department_id_idx" ON "hr_employees"("organization_id", "department_id");

-- CreateIndex
CREATE INDEX "hr_employees_organization_id_job_title_id_idx" ON "hr_employees"("organization_id", "job_title_id");

-- CreateIndex
CREATE INDEX "hr_employees_organization_id_employment_status_id_idx" ON "hr_employees"("organization_id", "employment_status_id");

-- CreateIndex
CREATE UNIQUE INDEX "hr_employees_organization_id_employee_number_key" ON "hr_employees"("organization_id", "employee_number");

-- CreateIndex
CREATE UNIQUE INDEX "hr_employees_organization_id_user_id_key" ON "hr_employees"("organization_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "hr_employees_organization_id_id_key" ON "hr_employees"("organization_id", "id");

-- CreateIndex
CREATE INDEX "hr_employee_status_history_organization_id_employee_id_effective_date_idx" ON "hr_employee_status_history"("organization_id", "employee_id", "effective_date");

-- CreateIndex
CREATE UNIQUE INDEX "hr_employee_status_history_organization_id_id_key" ON "hr_employee_status_history"("organization_id", "id");

-- CreateIndex
CREATE INDEX "hr_employment_assignments_organization_id_employee_id_effective_from_idx" ON "hr_employment_assignments"("organization_id", "employee_id", "effective_from");

-- CreateIndex
CREATE INDEX "hr_employment_assignments_organization_id_branch_id_is_primary_idx" ON "hr_employment_assignments"("organization_id", "branch_id", "is_primary");

-- CreateIndex
CREATE UNIQUE INDEX "hr_employment_assignments_organization_id_id_key" ON "hr_employment_assignments"("organization_id", "id");

-- CreateIndex
CREATE INDEX "hr_employee_qualifications_organization_id_employee_id_idx" ON "hr_employee_qualifications"("organization_id", "employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "hr_employee_qualifications_organization_id_id_key" ON "hr_employee_qualifications"("organization_id", "id");

-- CreateIndex
CREATE INDEX "hr_employee_certifications_organization_id_employee_id_expires_at_idx" ON "hr_employee_certifications"("organization_id", "employee_id", "expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "hr_employee_certifications_organization_id_id_key" ON "hr_employee_certifications"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "hr_employee_skills_organization_id_employee_id_skill_key" ON "hr_employee_skills"("organization_id", "employee_id", "skill");

-- CreateIndex
CREATE UNIQUE INDEX "hr_employee_skills_organization_id_id_key" ON "hr_employee_skills"("organization_id", "id");

-- CreateIndex
CREATE INDEX "hr_employee_notes_organization_id_employee_id_created_at_idx" ON "hr_employee_notes"("organization_id", "employee_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "hr_employee_notes_organization_id_id_key" ON "hr_employee_notes"("organization_id", "id");

-- CreateIndex
CREATE INDEX "hr_contracts_organization_id_employee_id_status_idx" ON "hr_contracts"("organization_id", "employee_id", "status");

-- CreateIndex
CREATE INDEX "hr_contracts_organization_id_branch_id_status_idx" ON "hr_contracts"("organization_id", "branch_id", "status");

-- CreateIndex
CREATE INDEX "hr_contracts_organization_id_end_date_idx" ON "hr_contracts"("organization_id", "end_date");

-- CreateIndex
CREATE UNIQUE INDEX "hr_contracts_organization_id_contract_number_key" ON "hr_contracts"("organization_id", "contract_number");

-- CreateIndex
CREATE UNIQUE INDEX "hr_contracts_organization_id_id_key" ON "hr_contracts"("organization_id", "id");

-- CreateIndex
CREATE INDEX "hr_contract_documents_organization_id_contract_id_idx" ON "hr_contract_documents"("organization_id", "contract_id");

-- CreateIndex
CREATE UNIQUE INDEX "hr_contract_documents_organization_id_contract_id_attachment_id_key" ON "hr_contract_documents"("organization_id", "contract_id", "attachment_id");

-- CreateIndex
CREATE UNIQUE INDEX "hr_contract_documents_organization_id_id_key" ON "hr_contract_documents"("organization_id", "id");

-- CreateIndex
CREATE INDEX "hr_employee_documents_organization_id_employee_id_category_id_idx" ON "hr_employee_documents"("organization_id", "employee_id", "category_id");

-- CreateIndex
CREATE INDEX "hr_employee_documents_organization_id_branch_id_expires_at_idx" ON "hr_employee_documents"("organization_id", "branch_id", "expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "hr_employee_documents_organization_id_employee_id_attachment_id_key" ON "hr_employee_documents"("organization_id", "employee_id", "attachment_id");

-- CreateIndex
CREATE UNIQUE INDEX "hr_employee_documents_organization_id_id_key" ON "hr_employee_documents"("organization_id", "id");

-- CreateIndex
CREATE INDEX "hr_document_access_logs_organization_id_employee_id_created_at_idx" ON "hr_document_access_logs"("organization_id", "employee_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "hr_document_access_logs_organization_id_id_key" ON "hr_document_access_logs"("organization_id", "id");

-- CreateIndex
CREATE INDEX "hr_staff_attendance_organization_id_branch_id_attendance_date_status_idx" ON "hr_staff_attendance"("organization_id", "branch_id", "attendance_date", "status");

-- CreateIndex
CREATE INDEX "hr_staff_attendance_organization_id_employee_id_attendance_date_idx" ON "hr_staff_attendance"("organization_id", "employee_id", "attendance_date");

-- CreateIndex
CREATE UNIQUE INDEX "hr_staff_attendance_organization_id_employee_id_attendance_date_key" ON "hr_staff_attendance"("organization_id", "employee_id", "attendance_date");

-- CreateIndex
CREATE UNIQUE INDEX "hr_staff_attendance_organization_id_id_key" ON "hr_staff_attendance"("organization_id", "id");

-- CreateIndex
CREATE INDEX "hr_attendance_corrections_organization_id_branch_id_status_idx" ON "hr_attendance_corrections"("organization_id", "branch_id", "status");

-- CreateIndex
CREATE INDEX "hr_attendance_corrections_organization_id_employee_id_created_at_idx" ON "hr_attendance_corrections"("organization_id", "employee_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "hr_attendance_corrections_organization_id_id_key" ON "hr_attendance_corrections"("organization_id", "id");

-- CreateIndex
CREATE INDEX "hr_leave_balances_organization_id_branch_id_period_key_idx" ON "hr_leave_balances"("organization_id", "branch_id", "period_key");

-- CreateIndex
CREATE UNIQUE INDEX "hr_leave_balances_organization_id_employee_id_leave_type_id_period_key_key" ON "hr_leave_balances"("organization_id", "employee_id", "leave_type_id", "period_key");

-- CreateIndex
CREATE UNIQUE INDEX "hr_leave_balances_organization_id_id_key" ON "hr_leave_balances"("organization_id", "id");

-- CreateIndex
CREATE INDEX "hr_leave_requests_organization_id_employee_id_status_idx" ON "hr_leave_requests"("organization_id", "employee_id", "status");

-- CreateIndex
CREATE INDEX "hr_leave_requests_organization_id_branch_id_status_start_date_idx" ON "hr_leave_requests"("organization_id", "branch_id", "status", "start_date");

-- CreateIndex
CREATE UNIQUE INDEX "hr_leave_requests_organization_id_id_key" ON "hr_leave_requests"("organization_id", "id");

-- CreateIndex
CREATE INDEX "hr_leave_request_history_organization_id_leave_request_id_created_at_idx" ON "hr_leave_request_history"("organization_id", "leave_request_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "hr_leave_request_history_organization_id_id_key" ON "hr_leave_request_history"("organization_id", "id");

-- CreateIndex
CREATE INDEX "hr_permission_requests_organization_id_branch_id_status_request_date_idx" ON "hr_permission_requests"("organization_id", "branch_id", "status", "request_date");

-- CreateIndex
CREATE INDEX "hr_permission_requests_organization_id_employee_id_request_date_idx" ON "hr_permission_requests"("organization_id", "employee_id", "request_date");

-- CreateIndex
CREATE UNIQUE INDEX "hr_permission_requests_organization_id_id_key" ON "hr_permission_requests"("organization_id", "id");

-- CreateIndex
CREATE INDEX "hr_evaluation_periods_organization_id_branch_id_status_idx" ON "hr_evaluation_periods"("organization_id", "branch_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "hr_evaluation_periods_organization_id_branch_id_code_key" ON "hr_evaluation_periods"("organization_id", "branch_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "hr_evaluation_periods_organization_id_id_key" ON "hr_evaluation_periods"("organization_id", "id");

-- CreateIndex
CREATE INDEX "hr_evaluation_templates_organization_id_branch_id_is_active_idx" ON "hr_evaluation_templates"("organization_id", "branch_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "hr_evaluation_templates_organization_id_branch_id_code_key" ON "hr_evaluation_templates"("organization_id", "branch_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "hr_evaluation_templates_organization_id_id_key" ON "hr_evaluation_templates"("organization_id", "id");

-- CreateIndex
CREATE INDEX "hr_evaluation_criteria_organization_id_template_id_sort_order_idx" ON "hr_evaluation_criteria"("organization_id", "template_id", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "hr_evaluation_criteria_organization_id_template_id_code_key" ON "hr_evaluation_criteria"("organization_id", "template_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "hr_evaluation_criteria_organization_id_id_key" ON "hr_evaluation_criteria"("organization_id", "id");

-- CreateIndex
CREATE INDEX "hr_evaluations_organization_id_branch_id_status_idx" ON "hr_evaluations"("organization_id", "branch_id", "status");

-- CreateIndex
CREATE INDEX "hr_evaluations_organization_id_reviewer_user_id_status_idx" ON "hr_evaluations"("organization_id", "reviewer_user_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "hr_evaluations_organization_id_employee_id_period_id_key" ON "hr_evaluations"("organization_id", "employee_id", "period_id");

-- CreateIndex
CREATE UNIQUE INDEX "hr_evaluations_organization_id_id_key" ON "hr_evaluations"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "hr_evaluation_scores_organization_id_evaluation_id_criterion_id_key" ON "hr_evaluation_scores"("organization_id", "evaluation_id", "criterion_id");

-- CreateIndex
CREATE UNIQUE INDEX "hr_evaluation_scores_organization_id_id_key" ON "hr_evaluation_scores"("organization_id", "id");

-- CreateIndex
CREATE INDEX "hr_training_courses_organization_id_branch_id_status_start_date_idx" ON "hr_training_courses"("organization_id", "branch_id", "status", "start_date");

-- CreateIndex
CREATE UNIQUE INDEX "hr_training_courses_organization_id_branch_id_code_key" ON "hr_training_courses"("organization_id", "branch_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "hr_training_courses_organization_id_id_key" ON "hr_training_courses"("organization_id", "id");

-- CreateIndex
CREATE INDEX "hr_training_attendees_organization_id_employee_id_completion_status_idx" ON "hr_training_attendees"("organization_id", "employee_id", "completion_status");

-- CreateIndex
CREATE UNIQUE INDEX "hr_training_attendees_organization_id_course_id_employee_id_key" ON "hr_training_attendees"("organization_id", "course_id", "employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "hr_training_attendees_organization_id_id_key" ON "hr_training_attendees"("organization_id", "id");

-- CreateIndex
CREATE INDEX "hr_training_plans_organization_id_employee_id_status_idx" ON "hr_training_plans"("organization_id", "employee_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "hr_training_plans_organization_id_id_key" ON "hr_training_plans"("organization_id", "id");

-- CreateIndex
CREATE INDEX "hr_employee_requests_organization_id_branch_id_status_idx" ON "hr_employee_requests"("organization_id", "branch_id", "status");

-- CreateIndex
CREATE INDEX "hr_employee_requests_organization_id_employee_id_status_idx" ON "hr_employee_requests"("organization_id", "employee_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "hr_employee_requests_organization_id_reference_number_key" ON "hr_employee_requests"("organization_id", "reference_number");

-- CreateIndex
CREATE UNIQUE INDEX "hr_employee_requests_organization_id_id_key" ON "hr_employee_requests"("organization_id", "id");

-- CreateIndex
CREATE INDEX "hr_employee_request_history_organization_id_request_id_created_at_idx" ON "hr_employee_request_history"("organization_id", "request_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "hr_employee_request_history_organization_id_id_key" ON "hr_employee_request_history"("organization_id", "id");

-- CreateIndex
CREATE INDEX "hr_letters_organization_id_employee_id_status_idx" ON "hr_letters"("organization_id", "employee_id", "status");

-- CreateIndex
CREATE INDEX "hr_letters_organization_id_branch_id_issued_at_idx" ON "hr_letters"("organization_id", "branch_id", "issued_at");

-- CreateIndex
CREATE UNIQUE INDEX "hr_letters_organization_id_reference_number_key" ON "hr_letters"("organization_id", "reference_number");

-- CreateIndex
CREATE UNIQUE INDEX "hr_letters_organization_id_id_key" ON "hr_letters"("organization_id", "id");

-- CreateIndex
CREATE INDEX "hr_letter_events_organization_id_letter_id_created_at_idx" ON "hr_letter_events"("organization_id", "letter_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "hr_letter_events_organization_id_id_key" ON "hr_letter_events"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "hr_teacher_subjects_organization_id_employee_id_subject_id_key" ON "hr_teacher_subjects"("organization_id", "employee_id", "subject_id");

-- CreateIndex
CREATE UNIQUE INDEX "hr_teacher_subjects_organization_id_id_key" ON "hr_teacher_subjects"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "hr_teacher_stages_organization_id_employee_id_stage_id_key" ON "hr_teacher_stages"("organization_id", "employee_id", "stage_id");

-- CreateIndex
CREATE UNIQUE INDEX "hr_teacher_stages_organization_id_id_key" ON "hr_teacher_stages"("organization_id", "id");

-- CreateIndex
CREATE INDEX "hr_teacher_class_assignments_organization_id_employee_id_academic_year_id_idx" ON "hr_teacher_class_assignments"("organization_id", "employee_id", "academic_year_id");

-- CreateIndex
CREATE INDEX "hr_teacher_class_assignments_organization_id_branch_id_section_id_academic_year_id_idx" ON "hr_teacher_class_assignments"("organization_id", "branch_id", "section_id", "academic_year_id");

-- CreateIndex
CREATE UNIQUE INDEX "hr_teacher_class_assignments_organization_id_id_key" ON "hr_teacher_class_assignments"("organization_id", "id");

-- ---------------------------------------------------------------------------
-- HR integrity triggers
-- ---------------------------------------------------------------------------

-- Append-only HR history and access logs.
CREATE TRIGGER "hr_employee_status_history_no_update"
BEFORE UPDATE ON "hr_employee_status_history"
BEGIN SELECT RAISE(ABORT, 'hr employee status history is append-only'); END;
CREATE TRIGGER "hr_employee_status_history_no_delete"
BEFORE DELETE ON "hr_employee_status_history"
BEGIN SELECT RAISE(ABORT, 'hr employee status history is append-only'); END;

CREATE TRIGGER "hr_employee_notes_no_update"
BEFORE UPDATE ON "hr_employee_notes"
BEGIN SELECT RAISE(ABORT, 'hr employee notes are append-only'); END;
CREATE TRIGGER "hr_employee_notes_no_delete"
BEFORE DELETE ON "hr_employee_notes"
BEGIN SELECT RAISE(ABORT, 'hr employee notes are append-only'); END;

CREATE TRIGGER "hr_document_access_logs_no_update"
BEFORE UPDATE ON "hr_document_access_logs"
BEGIN SELECT RAISE(ABORT, 'hr document access logs are append-only'); END;
CREATE TRIGGER "hr_document_access_logs_no_delete"
BEFORE DELETE ON "hr_document_access_logs"
BEGIN SELECT RAISE(ABORT, 'hr document access logs are append-only'); END;

CREATE TRIGGER "hr_leave_request_history_no_update"
BEFORE UPDATE ON "hr_leave_request_history"
BEGIN SELECT RAISE(ABORT, 'hr leave request history is append-only'); END;
CREATE TRIGGER "hr_leave_request_history_no_delete"
BEFORE DELETE ON "hr_leave_request_history"
BEGIN SELECT RAISE(ABORT, 'hr leave request history is append-only'); END;

CREATE TRIGGER "hr_employee_request_history_no_update"
BEFORE UPDATE ON "hr_employee_request_history"
BEGIN SELECT RAISE(ABORT, 'hr employee request history is append-only'); END;
CREATE TRIGGER "hr_employee_request_history_no_delete"
BEFORE DELETE ON "hr_employee_request_history"
BEGIN SELECT RAISE(ABORT, 'hr employee request history is append-only'); END;

CREATE TRIGGER "hr_letter_events_no_update"
BEFORE UPDATE ON "hr_letter_events"
BEGIN SELECT RAISE(ABORT, 'hr letter events are append-only'); END;
CREATE TRIGGER "hr_letter_events_no_delete"
BEFORE DELETE ON "hr_letter_events"
BEGIN SELECT RAISE(ABORT, 'hr letter events are append-only'); END;

-- Established HR records cannot be removed through ordinary workflows.
CREATE TRIGGER "hr_contracts_no_delete"
BEFORE DELETE ON "hr_contracts"
BEGIN SELECT RAISE(ABORT, 'hr contracts cannot be deleted'); END;
CREATE TRIGGER "hr_letters_no_delete"
BEFORE DELETE ON "hr_letters"
BEGIN SELECT RAISE(ABORT, 'hr letters cannot be deleted'); END;
CREATE TRIGGER "hr_employee_documents_no_delete"
BEFORE DELETE ON "hr_employee_documents"
BEGIN SELECT RAISE(ABORT, 'hr employee documents cannot be deleted'); END;
CREATE TRIGGER "hr_staff_attendance_no_delete"
BEFORE DELETE ON "hr_staff_attendance"
BEGIN SELECT RAISE(ABORT, 'hr staff attendance cannot be deleted'); END;
CREATE TRIGGER "hr_leave_requests_no_delete"
BEFORE DELETE ON "hr_leave_requests"
BEGIN SELECT RAISE(ABORT, 'hr leave requests cannot be deleted'); END;
CREATE TRIGGER "hr_employee_requests_no_delete"
BEFORE DELETE ON "hr_employee_requests"
BEGIN SELECT RAISE(ABORT, 'hr employee requests cannot be deleted'); END;

-- Approved final evaluations are immutable.
CREATE TRIGGER "hr_evaluations_approved_no_update"
BEFORE UPDATE ON "hr_evaluations"
WHEN OLD."status" = 'APPROVED'
BEGIN SELECT RAISE(ABORT, 'approved hr evaluations are immutable'); END;
CREATE TRIGGER "hr_evaluations_approved_no_delete"
BEFORE DELETE ON "hr_evaluations"
WHEN OLD."status" = 'APPROVED'
BEGIN SELECT RAISE(ABORT, 'approved hr evaluations cannot be deleted'); END;

-- Issued letters preserve their content snapshot; only status, reprint, and supersession change.
CREATE TRIGGER "hr_letters_immutable_content"
BEFORE UPDATE ON "hr_letters"
WHEN NEW."content_snapshot" <> OLD."content_snapshot"
  OR NEW."reference_number" <> OLD."reference_number"
  OR NEW."employee_id" <> OLD."employee_id"
  OR NEW."letter_type_code" <> OLD."letter_type_code"
  OR NEW."language" <> OLD."language"
  OR NEW."issued_by" <> OLD."issued_by"
  OR NEW."issued_at" <> OLD."issued_at"
BEGIN SELECT RAISE(ABORT, 'issued hr letter content is immutable'); END;

-- Basic value guards that services also validate.
CREATE TRIGGER "hr_contracts_validate"
BEFORE INSERT ON "hr_contracts"
WHEN NEW."status" NOT IN ('DRAFT','UNDER_REVIEW','APPROVED','ACTIVE','EXPIRED','RENEWED','TERMINATED','CANCELLED')
  OR (NEW."end_date" IS NOT NULL AND NEW."end_date" < NEW."start_date")
BEGIN SELECT RAISE(ABORT, 'invalid hr contract'); END;
CREATE TRIGGER "hr_contracts_validate_update"
BEFORE UPDATE ON "hr_contracts"
WHEN NEW."status" NOT IN ('DRAFT','UNDER_REVIEW','APPROVED','ACTIVE','EXPIRED','RENEWED','TERMINATED','CANCELLED')
  OR (NEW."end_date" IS NOT NULL AND NEW."end_date" < NEW."start_date")
BEGIN SELECT RAISE(ABORT, 'invalid hr contract'); END;

CREATE TRIGGER "hr_leave_requests_validate"
BEFORE INSERT ON "hr_leave_requests"
WHEN NEW."days" <= 0
  OR NEW."end_date" < NEW."start_date"
  OR NEW."status" NOT IN ('DRAFT','SUBMITTED','UNDER_REVIEW','APPROVED','REJECTED','CANCELLED','COMPLETED')
BEGIN SELECT RAISE(ABORT, 'invalid hr leave request'); END;
CREATE TRIGGER "hr_leave_requests_validate_update"
BEFORE UPDATE ON "hr_leave_requests"
WHEN NEW."days" <= 0
  OR NEW."end_date" < NEW."start_date"
  OR NEW."status" NOT IN ('DRAFT','SUBMITTED','UNDER_REVIEW','APPROVED','REJECTED','CANCELLED','COMPLETED')
BEGIN SELECT RAISE(ABORT, 'invalid hr leave request'); END;

CREATE TRIGGER "hr_staff_attendance_validate"
BEFORE INSERT ON "hr_staff_attendance"
WHEN NEW."late_minutes" < 0
  OR NEW."early_departure_minutes" < 0
  OR NEW."overtime_minutes" < 0
  OR NEW."status" NOT IN ('PRESENT','LATE','EARLY_DEPARTURE','ABSENT','ON_LEAVE','HOLIDAY','REMOTE','PARTIAL')
  OR NEW."source" NOT IN ('MANUAL','IMPORT','SYSTEM')
BEGIN SELECT RAISE(ABORT, 'invalid hr staff attendance'); END;
CREATE TRIGGER "hr_staff_attendance_validate_update"
BEFORE UPDATE ON "hr_staff_attendance"
WHEN NEW."late_minutes" < 0
  OR NEW."early_departure_minutes" < 0
  OR NEW."overtime_minutes" < 0
  OR NEW."status" NOT IN ('PRESENT','LATE','EARLY_DEPARTURE','ABSENT','ON_LEAVE','HOLIDAY','REMOTE','PARTIAL')
  OR NEW."source" NOT IN ('MANUAL','IMPORT','SYSTEM')
BEGIN SELECT RAISE(ABORT, 'invalid hr staff attendance'); END;

CREATE TRIGGER "hr_leave_balances_validate"
BEFORE INSERT ON "hr_leave_balances"
WHEN NEW."entitled_days" < 0
  OR NEW."accrued_days" < 0
  OR NEW."carried_over_days" < 0
  OR NEW."used_days" < 0
  OR NEW."pending_days" < 0
BEGIN SELECT RAISE(ABORT, 'invalid hr leave balance'); END;
CREATE TRIGGER "hr_leave_balances_validate_update"
BEFORE UPDATE ON "hr_leave_balances"
WHEN NEW."entitled_days" < 0
  OR NEW."accrued_days" < 0
  OR NEW."carried_over_days" < 0
  OR NEW."used_days" < 0
  OR NEW."pending_days" < 0
BEGIN SELECT RAISE(ABORT, 'invalid hr leave balance'); END;

-- ---------------------------------------------------------------------------
-- HR permissions. Both ADMIN and administrator receive the new codes.
-- ---------------------------------------------------------------------------
INSERT OR IGNORE INTO "permissions" ("id", "code", "module", "action", "scope", "name_en", "name_ar", "description") VALUES
('perm-hr-dashboard-view','hr.dashboard.view','hr.dashboard','view','branch','View HR dashboard','عرض لوحة الموارد البشرية','View branch HR totals and pending work.'),
('perm-hr-settings-manage','hr.settings.manage','hr.settings','manage','branch','Manage HR configuration','إدارة إعدادات الموارد البشرية','Configure employee numbering, departments, job titles, employment types, statuses, schedules, leave types, policies, and document categories.'),
('perm-hr-employee-view','hr.employee.view','hr.employee','view','branch','View employee directory','عرض دليل الموظفين','View employee master records and non-confidential professional information.'),
('perm-hr-employee-create','hr.employee.create','hr.employee','create','branch','Create employees','إنشاء الموظفين','Register new employee master records.'),
('perm-hr-employee-update','hr.employee.update','hr.employee','update','branch','Update employees','تحديث الموظفين','Edit employee records, qualifications, certifications, skills, notes, and status history.'),
('perm-hr-employee-confidential-view','hr.employee.confidential.view','hr.employee','view','branch','View confidential employee data','عرض بيانات الموظفين السرية','View confidential notes, documents, and confidential professional details.'),
('perm-hr-contract-manage','hr.contract.manage','hr.contract','manage','branch','Manage employment contracts','إدارة عقود العمل','Create, approve, activate, renew, terminate, and cancel employment contracts.'),
('perm-hr-assignment-manage','hr.assignment.manage','hr.assignment','manage','branch','Manage organizational assignments','إدارة التعيينات التنظيمية','Record branch, department, job title, grade, and manager assignments.'),
('perm-hr-attendance-view','hr.attendance.view','hr.attendance','view','branch','View staff attendance','عرض حضور الموظفين','View staff attendance records and summaries.'),
('perm-hr-attendance-manage','hr.attendance.manage','hr.attendance','manage','branch','Manage staff attendance','إدارة حضور الموظفين','Record staff attendance, overtime, and correction requests.'),
('perm-hr-attendance-correction-approve','hr.attendance.correction.approve','hr.attendance','approve','branch','Approve attendance corrections','اعتماد تصحيحات الحضور','Approve or reject attendance correction requests with a reason.'),
('perm-hr-leave-view','hr.leave.view','hr.leave','view','branch','View leave requests','عرض طلبات الإجازة','View staff leave balances and requests.'),
('perm-hr-leave-manage','hr.leave.manage','hr.leave','manage','branch','Manage leave requests','إدارة طلبات الإجازة','Create, submit, cancel, complete, and adjust leave requests and balances.'),
('perm-hr-leave-approve','hr.leave.approve','hr.leave','approve','branch','Approve leave requests','اعتماد طلبات الإجازة','Approve or reject leave requests and update balances.'),
('perm-hr-evaluation-view','hr.evaluation.view','hr.evaluation','view','branch','View performance evaluations','عرض تقييمات الأداء','View evaluations for assigned employees.'),
('perm-hr-evaluation-manage','hr.evaluation.manage','hr.evaluation','manage','branch','Manage performance evaluations','إدارة تقييمات الأداء','Configure periods, templates, criteria, reviewer scores, and approvals.'),
('perm-hr-evaluation-confidential-view','hr.evaluation.confidential.view','hr.evaluation','view','branch','View confidential evaluations','عرض التقييمات السرية','View final evaluation scores and confidential reviewer comments.'),
('perm-hr-training-view','hr.training.view','hr.training','view','branch','View training records','عرض سجلات التدريب','View training courses, attendance, and development plans.'),
('perm-hr-training-manage','hr.training.manage','hr.training','manage','branch','Manage training records','إدارة سجلات التدريب','Create training courses, attendees, certificates, and development plans.'),
('perm-hr-document-view','hr.document.view','hr.document','view','branch','View employee documents','عرض مستندات الموظفين','View authorized non-confidential employee documents.'),
('perm-hr-document-manage','hr.document.manage','hr.document','manage','branch','Manage employee documents','إدارة مستندات الموظفين','Upload, replace, and categorize employee documents.'),
('perm-hr-request-view','hr.request.view','hr.request','view','branch','View employee HR requests','عرض طلبات الموظفين','View employee requests and issued HR letters.'),
('perm-hr-request-manage','hr.request.manage','hr.request','manage','branch','Manage employee HR requests','إدارة طلبات الموظفين','Review, return, approve, reject, complete, and cancel employee requests.'),
('perm-hr-letter-issue','hr.letter.issue','hr.letter','manage','branch','Issue HR letters','إصدار خطابات الموظفين','Generate, reprint, cancel, and supersede HR letters.'),
('perm-hr-teacher-manage','hr.teacher.manage','hr.teacher','manage','branch','Manage teacher records','إدارة سجلات المعلمين','Record teaching subjects, stages, qualifications, and authorized class assignments.'),
('perm-hr-report-view','hr.report.view','hr.report','view','branch','View HR reports','عرض تقارير الموارد البشرية','View HR operational reports.'),
('perm-hr-report-export','hr.report.export','hr.report','export','branch','Export HR reports','تصدير تقارير الموارد البشرية','Export HR reports to CSV.'),
('perm-hr-self-view','hr.self.view','hr.self','view','branch','View own employment information','عرض بيانات الموظف الشخصية','View own permitted employment, attendance, leave, training, and document information.'),
('perm-hr-self-request','hr.self.request','hr.self','create','branch','Submit own HR requests','تقديم طلبات الموارد البشرية الشخصية','Submit own leave, permission, attendance correction, and HR requests.');

INSERT OR IGNORE INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
CROSS JOIN "permissions" p
WHERE r."code" IN ('ADMIN', 'administrator')
  AND p."code" LIKE 'hr.%';
