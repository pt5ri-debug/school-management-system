export const DOCUMENT_PERMISSIONS = {
  dashboardView: 'documents.dashboard.view',
  documentView: 'documents.document.view',
  documentCreate: 'documents.document.create',
  documentUpdate: 'documents.document.update',
  documentDownload: 'documents.document.download',
  documentPreview: 'documents.document.preview',
  documentVersion: 'documents.document.version',
  documentAssociate: 'documents.document.associate',
  documentApprove: 'documents.document.approve',
  documentArchive: 'documents.document.archive',
  documentRestore: 'documents.document.restore',
  documentDispose: 'documents.document.dispose',
  confidentialView: 'documents.confidential.view',
  categoryView: 'documents.category.view',
  categoryManage: 'documents.category.manage',
  settingsManage: 'documents.settings.manage',
  retentionView: 'documents.retention.view',
  retentionManage: 'documents.retention.manage',
  auditView: 'documents.audit.view',
  integrityView: 'documents.integrity.view',
  integrityManage: 'documents.integrity.manage',
  bulkImport: 'documents.bulk.import',
  export: 'documents.export',
  templateManage: 'documents.template.manage',
} as const;

export const DOCUMENT_ADMIN_PERMISSIONS = Object.values(DOCUMENT_PERMISSIONS);

export const CONFIDENTIALITY_LEVELS = [
  'INTERNAL',
  'PUBLIC',
  'CONFIDENTIAL',
  'HIGHLY_CONFIDENTIAL',
] as const;
export type ConfidentialityLevel = (typeof CONFIDENTIALITY_LEVELS)[number];

export const DOCUMENT_STATUSES = [
  'DRAFT',
  'PENDING_REVIEW',
  'APPROVED',
  'REJECTED',
  'ACTIVE',
  'SUPERSEDED',
  'ARCHIVED',
  'EXPIRED',
  'CANCELLED',
] as const;
export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];

export const DOCUMENT_STATUS_TRANSITIONS: Record<DocumentStatus, DocumentStatus[]> = {
  DRAFT: ['PENDING_REVIEW', 'CANCELLED'],
  PENDING_REVIEW: ['APPROVED', 'REJECTED', 'DRAFT', 'CANCELLED'],
  APPROVED: ['ACTIVE', 'CANCELLED'],
  REJECTED: ['DRAFT', 'CANCELLED'],
  ACTIVE: ['SUPERSEDED', 'ARCHIVED', 'EXPIRED', 'CANCELLED'],
  SUPERSEDED: ['ARCHIVED'],
  ARCHIVED: ['ACTIVE'],
  EXPIRED: ['ARCHIVED', 'ACTIVE'],
  CANCELLED: [],
};

export const APPROVAL_ACTIONS = ['SUBMIT', 'APPROVE', 'REJECT', 'RETURN', 'CANCEL'] as const;

export const DEFAULT_MIME_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'image/jpeg',
  'image/png',
  'image/tiff',
  'text/plain',
] as const;

export const MIME_EXTENSIONS: Record<string, string[]> = {
  'application/pdf': ['.pdf'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': ['.pptx'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/tiff': ['.tif', '.tiff'],
  'text/plain': ['.txt'],
};

export const PREVIEWABLE_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/tiff',
]);

export interface DefaultDocumentCategory {
  code: string;
  nameEn: string;
  nameAr: string;
  defaultConfidentiality: ConfidentialityLevel;
  isSensitive: boolean;
  requiresApproval: boolean;
  sortOrder: number;
}

export const DEFAULT_DOCUMENT_CATEGORIES: DefaultDocumentCategory[] = [
  {
    code: 'STUDENT_RECORDS',
    nameEn: 'Student records',
    nameAr: 'سجلات الطلاب',
    defaultConfidentiality: 'INTERNAL',
    isSensitive: false,
    requiresApproval: false,
    sortOrder: 10,
  },
  {
    code: 'STUDENT_RESTRICTED',
    nameEn: 'Restricted student records',
    nameAr: 'سجلات الطلاب المقيدة',
    defaultConfidentiality: 'CONFIDENTIAL',
    isSensitive: true,
    requiresApproval: true,
    sortOrder: 20,
  },
  {
    code: 'GUARDIAN_RECORDS',
    nameEn: 'Guardian records',
    nameAr: 'سجلات أولياء الأمور',
    defaultConfidentiality: 'CONFIDENTIAL',
    isSensitive: true,
    requiresApproval: false,
    sortOrder: 30,
  },
  {
    code: 'STUDENT_AFFAIRS',
    nameEn: 'Student affairs',
    nameAr: 'شؤون الطلاب',
    defaultConfidentiality: 'INTERNAL',
    isSensitive: false,
    requiresApproval: false,
    sortOrder: 40,
  },
  {
    code: 'EXAM_RECORDS',
    nameEn: 'Examination records',
    nameAr: 'سجلات الاختبارات',
    defaultConfidentiality: 'INTERNAL',
    isSensitive: false,
    requiresApproval: false,
    sortOrder: 50,
  },
  {
    code: 'EMPLOYEE_RECORDS',
    nameEn: 'Employee records',
    nameAr: 'سجلات الموظفين',
    defaultConfidentiality: 'CONFIDENTIAL',
    isSensitive: true,
    requiresApproval: false,
    sortOrder: 60,
  },
  {
    code: 'EMPLOYEE_CONFIDENTIAL',
    nameEn: 'Confidential employee records',
    nameAr: 'سجلات الموظفين السرية',
    defaultConfidentiality: 'HIGHLY_CONFIDENTIAL',
    isSensitive: true,
    requiresApproval: true,
    sortOrder: 70,
  },
  {
    code: 'PAYROLL_RECORDS',
    nameEn: 'Payroll records',
    nameAr: 'سجلات الرواتب',
    defaultConfidentiality: 'HIGHLY_CONFIDENTIAL',
    isSensitive: true,
    requiresApproval: true,
    sortOrder: 80,
  },
  {
    code: 'FINANCE_RECORDS',
    nameEn: 'Financial records',
    nameAr: 'السجلات المالية',
    defaultConfidentiality: 'CONFIDENTIAL',
    isSensitive: true,
    requiresApproval: false,
    sortOrder: 90,
  },
  {
    code: 'PROCUREMENT_RECORDS',
    nameEn: 'Procurement records',
    nameAr: 'سجلات المشتريات',
    defaultConfidentiality: 'INTERNAL',
    isSensitive: false,
    requiresApproval: false,
    sortOrder: 100,
  },
  {
    code: 'ASSET_RECORDS',
    nameEn: 'Asset records',
    nameAr: 'سجلات الأصول',
    defaultConfidentiality: 'INTERNAL',
    isSensitive: false,
    requiresApproval: false,
    sortOrder: 110,
  },
  {
    code: 'MAINTENANCE_RECORDS',
    nameEn: 'Maintenance records',
    nameAr: 'سجلات الصيانة',
    defaultConfidentiality: 'INTERNAL',
    isSensitive: false,
    requiresApproval: false,
    sortOrder: 120,
  },
  {
    code: 'TRANSPORTATION_RECORDS',
    nameEn: 'Transportation records',
    nameAr: 'سجلات النقل',
    defaultConfidentiality: 'INTERNAL',
    isSensitive: false,
    requiresApproval: false,
    sortOrder: 130,
  },
  {
    code: 'LIBRARY_RECORDS',
    nameEn: 'Library records',
    nameAr: 'سجلات المكتبة',
    defaultConfidentiality: 'INTERNAL',
    isSensitive: false,
    requiresApproval: false,
    sortOrder: 140,
  },
  {
    code: 'COMMUNICATIONS',
    nameEn: 'Communications',
    nameAr: 'الاتصالات',
    defaultConfidentiality: 'INTERNAL',
    isSensitive: false,
    requiresApproval: false,
    sortOrder: 150,
  },
  {
    code: 'GENERAL_CORRESPONDENCE',
    nameEn: 'General correspondence',
    nameAr: 'المراسلات العامة',
    defaultConfidentiality: 'INTERNAL',
    isSensitive: false,
    requiresApproval: false,
    sortOrder: 160,
  },
  {
    code: 'POLICIES_PROCEDURES',
    nameEn: 'Policies and procedures',
    nameAr: 'السياسات والإجراءات',
    defaultConfidentiality: 'INTERNAL',
    isSensitive: false,
    requiresApproval: true,
    sortOrder: 170,
  },
  {
    code: 'MEETING_MINUTES',
    nameEn: 'Meeting minutes',
    nameAr: 'محاضر الاجتماعات',
    defaultConfidentiality: 'INTERNAL',
    isSensitive: false,
    requiresApproval: false,
    sortOrder: 180,
  },
];

export interface AssociationTarget {
  table: string;
  permission: string;
  hasBranch: boolean;
  labelEn: string;
  labelAr: string;
}

export const ASSOCIATION_TARGETS: Record<string, AssociationTarget> = {
  STUDENT: {
    table: 'students',
    permission: 'student.profile.view',
    hasBranch: true,
    labelEn: 'Student',
    labelAr: 'طالب',
  },
  GUARDIAN: {
    table: 'guardians',
    permission: 'guardian.view',
    hasBranch: true,
    labelEn: 'Guardian',
    labelAr: 'ولي أمر',
  },
  ADMISSION_APPLICATION: {
    table: 'admission_applications',
    permission: 'admission.application.view',
    hasBranch: true,
    labelEn: 'Admission application',
    labelAr: 'طلب قبول',
  },
  STUDENT_ENROLLMENT: {
    table: 'student_enrollments',
    permission: 'enrollment.view',
    hasBranch: true,
    labelEn: 'Enrollment',
    labelAr: 'تسجيل طالب',
  },
  STUDENT_AFFAIRS_REQUEST: {
    table: 'student_affairs_requests',
    permission: 'student-affairs.request.view',
    hasBranch: true,
    labelEn: 'Student affairs request',
    labelAr: 'طلب شؤون طلاب',
  },
  EXAM: {
    table: 'exams',
    permission: 'exam.view',
    hasBranch: true,
    labelEn: 'Examination',
    labelAr: 'اختبار',
  },
  INVOICE: {
    table: 'invoices',
    permission: 'finance.invoice.view',
    hasBranch: true,
    labelEn: 'Invoice',
    labelAr: 'فاتورة',
  },
  PAYMENT: {
    table: 'payments',
    permission: 'finance.payment.view',
    hasBranch: true,
    labelEn: 'Payment receipt',
    labelAr: 'إيصال دفع',
  },
  EMPLOYEE: {
    table: 'hr_employees',
    permission: 'hr.employee.view',
    hasBranch: true,
    labelEn: 'Employee',
    labelAr: 'موظف',
  },
  PAYROLL_PERIOD: {
    table: 'payroll_periods',
    permission: 'payroll.report.view',
    hasBranch: true,
    labelEn: 'Payroll period',
    labelAr: 'فترة رواتب',
  },
  SUPPLIER: {
    table: 'suppliers',
    permission: 'procurement.supplier.view',
    hasBranch: true,
    labelEn: 'Supplier',
    labelAr: 'مورد',
  },
  PURCHASE_ORDER: {
    table: 'purchase_orders',
    permission: 'procurement.purchase_order.view',
    hasBranch: true,
    labelEn: 'Purchase order',
    labelAr: 'أمر شراء',
  },
  INVENTORY_ITEM: {
    table: 'inventory_items',
    permission: 'inventory.item.view',
    hasBranch: false,
    labelEn: 'Inventory item',
    labelAr: 'صنف مخزون',
  },
  FIXED_ASSET: {
    table: 'fixed_assets',
    permission: 'assets.view',
    hasBranch: true,
    labelEn: 'Fixed asset',
    labelAr: 'أصل ثابت',
  },
  WORK_ORDER: {
    table: 'work_orders',
    permission: 'maintenance.work_order.view',
    hasBranch: true,
    labelEn: 'Maintenance work order',
    labelAr: 'أمر عمل صيانة',
  },
  VEHICLE: {
    table: 'transportation_vehicles',
    permission: 'transportation.vehicles.view',
    hasBranch: true,
    labelEn: 'Vehicle',
    labelAr: 'مركبة',
  },
  LIBRARY_TITLE: {
    table: 'book_titles',
    permission: 'library.catalog.view',
    hasBranch: false,
    labelEn: 'Library title',
    labelAr: 'عنوان مكتبي',
  },
  ANNOUNCEMENT: {
    table: 'announcements',
    permission: 'communications.announcement.view',
    hasBranch: true,
    labelEn: 'Announcement',
    labelAr: 'إعلان',
  },
};

export const DOCUMENT_AUDIT_ACTIONS = {
  created: 'documents.created',
  updated: 'documents.updated',
  versionCreated: 'documents.version.created',
  versionRestored: 'documents.version.restored',
  associationAdded: 'documents.association.added',
  associationRemoved: 'documents.association.removed',
  submitted: 'documents.approval.submitted',
  approved: 'documents.approval.approved',
  rejected: 'documents.approval.rejected',
  archived: 'documents.archived',
  restored: 'documents.restored',
  retentionAssigned: 'documents.retention.assigned',
  disposalApproved: 'documents.disposal.approved',
  disposed: 'documents.disposed',
  downloaded: 'documents.downloaded',
  previewed: 'documents.previewed',
  integrityScanned: 'documents.integrity.scanned',
  bulkRegistered: 'documents.bulk.registered',
  exported: 'documents.exported',
  configurationChanged: 'documents.configuration.changed',
} as const;

export const DOCUMENT_MAX_PAGE_SIZE = 100;
