-- SQLite unique indexes allow multiple NULL values, so legacy rows without an identifier remain valid.
CREATE UNIQUE INDEX "students_organization_id_national_id_key" ON "students"("organization_id", "national_id");
CREATE UNIQUE INDEX "students_organization_id_school_student_code_key" ON "students"("organization_id", "school_student_code");
CREATE UNIQUE INDEX "students_organization_id_student_code_key" ON "students"("organization_id", "student_code");
CREATE UNIQUE INDEX "students_organization_id_registration_number_key" ON "students"("organization_id", "registration_number");
