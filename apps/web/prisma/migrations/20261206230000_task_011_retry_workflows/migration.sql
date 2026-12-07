-- A rejected or cancelled withdrawal/re-admission is retained for audit, but a new
-- attempt must be allowed for the same enrollment/withdrawal. The service layer
-- prevents more than one open attempt at a time.
DROP INDEX "student_withdrawals_organization_id_enrollment_id_key";
DROP INDEX "student_re_admissions_organization_id_withdrawal_id_key";

CREATE INDEX "student_withdrawals_organization_id_enrollment_id_status_idx" ON "student_withdrawals"("organization_id", "enrollment_id", "status");
CREATE INDEX "student_re_admissions_organization_id_withdrawal_id_status_idx" ON "student_re_admissions"("organization_id", "withdrawal_id", "status");
