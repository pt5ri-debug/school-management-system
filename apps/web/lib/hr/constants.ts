export const HR_PERMISSIONS = {
  dashboardView: 'hr.dashboard.view',
  settingsManage: 'hr.settings.manage',
  employeeView: 'hr.employee.view',
  employeeCreate: 'hr.employee.create',
  employeeUpdate: 'hr.employee.update',
  employeeConfidentialView: 'hr.employee.confidential.view',
  contractManage: 'hr.contract.manage',
  assignmentManage: 'hr.assignment.manage',
  attendanceView: 'hr.attendance.view',
  attendanceManage: 'hr.attendance.manage',
  attendanceCorrectionApprove: 'hr.attendance.correction.approve',
  leaveView: 'hr.leave.view',
  leaveManage: 'hr.leave.manage',
  leaveApprove: 'hr.leave.approve',
  evaluationView: 'hr.evaluation.view',
  evaluationManage: 'hr.evaluation.manage',
  evaluationConfidentialView: 'hr.evaluation.confidential.view',
  trainingView: 'hr.training.view',
  trainingManage: 'hr.training.manage',
  documentView: 'hr.document.view',
  documentManage: 'hr.document.manage',
  requestView: 'hr.request.view',
  requestManage: 'hr.request.manage',
  letterIssue: 'hr.letter.issue',
  teacherManage: 'hr.teacher.manage',
  reportView: 'hr.report.view',
  reportExport: 'hr.report.export',
  selfView: 'hr.self.view',
  selfRequest: 'hr.self.request',
} as const;

export type HrPermission = (typeof HR_PERMISSIONS)[keyof typeof HR_PERMISSIONS];

export const HR_ADMIN_PERMISSIONS = [
  HR_PERMISSIONS.dashboardView,
  HR_PERMISSIONS.settingsManage,
  HR_PERMISSIONS.employeeView,
  HR_PERMISSIONS.employeeCreate,
  HR_PERMISSIONS.employeeUpdate,
  HR_PERMISSIONS.employeeConfidentialView,
  HR_PERMISSIONS.contractManage,
  HR_PERMISSIONS.assignmentManage,
  HR_PERMISSIONS.attendanceView,
  HR_PERMISSIONS.attendanceManage,
  HR_PERMISSIONS.attendanceCorrectionApprove,
  HR_PERMISSIONS.leaveView,
  HR_PERMISSIONS.leaveManage,
  HR_PERMISSIONS.leaveApprove,
  HR_PERMISSIONS.evaluationView,
  HR_PERMISSIONS.evaluationManage,
  HR_PERMISSIONS.evaluationConfidentialView,
  HR_PERMISSIONS.trainingView,
  HR_PERMISSIONS.trainingManage,
  HR_PERMISSIONS.documentView,
  HR_PERMISSIONS.documentManage,
  HR_PERMISSIONS.requestView,
  HR_PERMISSIONS.requestManage,
  HR_PERMISSIONS.letterIssue,
  HR_PERMISSIONS.teacherManage,
  HR_PERMISSIONS.reportView,
  HR_PERMISSIONS.reportExport,
] as const;

export const HR_AUDIT_ACTIONS = {
  settingsConfigured: 'hr.settings.configured',
  configCreated: 'hr.configuration.created',
  configUpdated: 'hr.configuration.updated',
  employeeCreated: 'hr.employee.created',
  employeeUpdated: 'hr.employee.updated',
  employeeStatusChanged: 'hr.employee.status_changed',
  employeeAssignmentCreated: 'hr.employee.assignment_created',
  employeeNoteAdded: 'hr.employee.note_added',
  employeeDocumentUploaded: 'hr.employee.document_uploaded',
  employeeDocumentAccessed: 'hr.employee.document_accessed',
  contractCreated: 'hr.contract.created',
  contractUpdated: 'hr.contract.updated',
  contractStatusChanged: 'hr.contract.status_changed',
  contractRenewed: 'hr.contract.renewed',
  attendanceRecorded: 'hr.attendance.recorded',
  attendanceCorrected: 'hr.attendance.corrected',
  attendanceCorrectionRequested: 'hr.attendance.correction_requested',
  attendanceCorrectionReviewed: 'hr.attendance.correction_reviewed',
  leaveBalanceSet: 'hr.leave.balance_set',
  leaveRequested: 'hr.leave.requested',
  leaveReviewed: 'hr.leave.reviewed',
  leaveCancelled: 'hr.leave.cancelled',
  permissionRequested: 'hr.permission.requested',
  permissionReviewed: 'hr.permission.reviewed',
  evaluationCreated: 'hr.evaluation.created',
  evaluationUpdated: 'hr.evaluation.updated',
  evaluationApproved: 'hr.evaluation.approved',
  trainingCourseCreated: 'hr.training.course_created',
  trainingAttendeeSaved: 'hr.training.attendee_saved',
  trainingPlanSaved: 'hr.training.plan_saved',
  employeeRequestCreated: 'hr.employee_request.created',
  employeeRequestTransitioned: 'hr.employee_request.transitioned',
  letterIssued: 'hr.letter.issued',
  letterReprinted: 'hr.letter.reprinted',
  letterCancelled: 'hr.letter.cancelled',
  letterSuperseded: 'hr.letter.superseded',
  teacherDataSaved: 'hr.teacher.data_saved',
  reportExported: 'hr.report.exported',
} as const;

export const HR_EMPLOYMENT_STATUS_CATEGORIES = [
  'ACTIVE',
  'PROBATION',
  'SUSPENDED',
  'SEPARATED',
] as const;
export type HrEmploymentStatusCategory = (typeof HR_EMPLOYMENT_STATUS_CATEGORIES)[number];

export const HR_UNIT_TYPES = ['DEPARTMENT', 'SECTION', 'UNIT'] as const;
export type HrUnitType = (typeof HR_UNIT_TYPES)[number];

export const HR_ASSIGNMENT_TYPES = [
  'HIRE',
  'PROMOTION',
  'TRANSFER',
  'DEPARTMENT_CHANGE',
  'JOB_TITLE_CHANGE',
  'ADDITIONAL_RESPONSIBILITY',
  'OTHER',
] as const;
export type HrAssignmentType = (typeof HR_ASSIGNMENT_TYPES)[number];

export const HR_CONTRACT_STATUSES = [
  'DRAFT',
  'UNDER_REVIEW',
  'APPROVED',
  'ACTIVE',
  'EXPIRED',
  'RENEWED',
  'TERMINATED',
  'CANCELLED',
] as const;
export type HrContractStatus = (typeof HR_CONTRACT_STATUSES)[number];

export const HR_CONTRACT_TRANSITIONS: Record<HrContractStatus, readonly HrContractStatus[]> = {
  DRAFT: ['UNDER_REVIEW', 'CANCELLED'],
  UNDER_REVIEW: ['APPROVED', 'DRAFT', 'CANCELLED'],
  APPROVED: ['ACTIVE', 'CANCELLED'],
  ACTIVE: ['EXPIRED', 'RENEWED', 'TERMINATED'],
  EXPIRED: ['RENEWED'],
  RENEWED: [],
  TERMINATED: [],
  CANCELLED: [],
};

export const HR_ATTENDANCE_STATUSES = [
  'PRESENT',
  'LATE',
  'EARLY_DEPARTURE',
  'ABSENT',
  'ON_LEAVE',
  'HOLIDAY',
  'REMOTE',
  'PARTIAL',
] as const;
export type HrAttendanceStatus = (typeof HR_ATTENDANCE_STATUSES)[number];

export const HR_ATTENDANCE_SOURCES = ['MANUAL', 'IMPORT', 'SYSTEM'] as const;
export type HrAttendanceSource = (typeof HR_ATTENDANCE_SOURCES)[number];

export const HR_CORRECTION_STATUSES = ['SUBMITTED', 'APPROVED', 'REJECTED', 'CANCELLED'] as const;
export type HrCorrectionStatus = (typeof HR_CORRECTION_STATUSES)[number];

export const HR_LEAVE_CATEGORIES = [
  'ANNUAL',
  'SICK',
  'EMERGENCY',
  'UNPAID',
  'MATERNITY',
  'PATERNITY',
  'OFFICIAL',
  'OTHER',
] as const;
export type HrLeaveCategory = (typeof HR_LEAVE_CATEGORIES)[number];

export const HR_ACCRUAL_PERIODS = ['NONE', 'MONTHLY', 'QUARTERLY', 'ANNUAL'] as const;
export type HrAccrualPeriod = (typeof HR_ACCRUAL_PERIODS)[number];

export const HR_LEAVE_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'UNDER_REVIEW',
  'APPROVED',
  'REJECTED',
  'CANCELLED',
  'COMPLETED',
] as const;
export type HrLeaveStatus = (typeof HR_LEAVE_STATUSES)[number];

export const HR_LEAVE_TRANSITIONS: Record<HrLeaveStatus, readonly HrLeaveStatus[]> = {
  DRAFT: ['SUBMITTED', 'CANCELLED'],
  SUBMITTED: ['UNDER_REVIEW', 'APPROVED', 'REJECTED', 'CANCELLED'],
  UNDER_REVIEW: ['APPROVED', 'REJECTED', 'CANCELLED'],
  APPROVED: ['COMPLETED', 'CANCELLED'],
  REJECTED: [],
  CANCELLED: [],
  COMPLETED: [],
};

export const HR_PERMISSION_REQUEST_TYPES = [
  'LATE_ARRIVAL',
  'EARLY_DEPARTURE',
  'SHORT_ABSENCE',
] as const;
export type HrPermissionRequestType = (typeof HR_PERMISSION_REQUEST_TYPES)[number];

export const HR_PERMISSION_REQUEST_STATUSES = [
  'SUBMITTED',
  'UNDER_REVIEW',
  'APPROVED',
  'REJECTED',
  'CANCELLED',
] as const;
export type HrPermissionRequestStatus = (typeof HR_PERMISSION_REQUEST_STATUSES)[number];

export const HR_EVALUATION_STATUSES = [
  'DRAFT',
  'SELF_ASSESSMENT',
  'SUBMITTED',
  'UNDER_REVIEW',
  'APPROVED',
  'REJECTED',
] as const;
export type HrEvaluationStatus = (typeof HR_EVALUATION_STATUSES)[number];

export const HR_EVALUATION_TRANSITIONS: Record<HrEvaluationStatus, readonly HrEvaluationStatus[]> =
  {
    DRAFT: ['SELF_ASSESSMENT', 'SUBMITTED', 'UNDER_REVIEW', 'REJECTED'],
    SELF_ASSESSMENT: ['SUBMITTED', 'UNDER_REVIEW'],
    SUBMITTED: ['UNDER_REVIEW', 'REJECTED'],
    UNDER_REVIEW: ['APPROVED', 'REJECTED'],
    APPROVED: [],
    REJECTED: ['DRAFT', 'UNDER_REVIEW'],
  };

export const HR_TRAINING_DELIVERY_METHODS = ['ONSITE', 'ONLINE', 'HYBRID'] as const;
export type HrTrainingDeliveryMethod = (typeof HR_TRAINING_DELIVERY_METHODS)[number];

export const HR_TRAINING_STATUSES = ['PLANNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const;
export type HrTrainingStatus = (typeof HR_TRAINING_STATUSES)[number];

export const HR_TRAINING_COMPLETION_STATUSES = [
  'REGISTERED',
  'ATTENDED',
  'COMPLETED',
  'FAILED',
  'CANCELLED',
] as const;
export type HrTrainingCompletionStatus = (typeof HR_TRAINING_COMPLETION_STATUSES)[number];

export const HR_TRAINING_PLAN_STATUSES = [
  'PLANNED',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
] as const;

export const HR_REQUEST_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'UNDER_REVIEW',
  'RETURNED_FOR_CORRECTION',
  'APPROVED',
  'REJECTED',
  'COMPLETED',
  'CANCELLED',
] as const;
export type HrRequestStatus = (typeof HR_REQUEST_STATUSES)[number];

export const HR_REQUEST_TRANSITIONS: Record<HrRequestStatus, readonly HrRequestStatus[]> = {
  DRAFT: ['SUBMITTED', 'CANCELLED'],
  SUBMITTED: ['UNDER_REVIEW', 'RETURNED_FOR_CORRECTION', 'APPROVED', 'REJECTED', 'CANCELLED'],
  UNDER_REVIEW: ['RETURNED_FOR_CORRECTION', 'APPROVED', 'REJECTED', 'CANCELLED'],
  RETURNED_FOR_CORRECTION: ['SUBMITTED', 'CANCELLED'],
  APPROVED: ['COMPLETED', 'CANCELLED'],
  REJECTED: [],
  COMPLETED: [],
  CANCELLED: [],
};

export const HR_LETTER_STATUSES = ['ISSUED', 'CANCELLED', 'SUPERSEDED'] as const;
export type HrLetterStatus = (typeof HR_LETTER_STATUSES)[number];

export const HR_TEACHER_ASSIGNMENT_ROLES = ['TEACHER', 'CO_TEACHER', 'SUPERVISOR'] as const;
export type HrTeacherAssignmentRole = (typeof HR_TEACHER_ASSIGNMENT_ROLES)[number];

export const HR_SKILL_PROFICIENCIES = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'EXPERT'] as const;

export const HR_REPORT_TYPES = [
  'EMPLOYEE_DIRECTORY',
  'HEADCOUNT_BY_BRANCH',
  'EMPLOYEES_BY_DEPARTMENT',
  'EMPLOYEES_BY_JOB_TITLE',
  'EMPLOYMENT_STATUS',
  'CONTRACT_EXPIRY',
  'TRANSFERS',
  'ATTENDANCE_SUMMARY',
  'LATE_AND_ABSENCE',
  'LEAVE_BALANCES',
  'LEAVE_REQUESTS',
  'OVERTIME',
  'TRAINING_PARTICIPATION',
  'EVALUATION_STATUS',
  'DOCUMENT_COMPLETENESS',
] as const;
export type HrReportType = (typeof HR_REPORT_TYPES)[number];

export const HR_CONFIDENTIAL_ACTIONS = ['VIEW', 'DOWNLOAD'] as const;
