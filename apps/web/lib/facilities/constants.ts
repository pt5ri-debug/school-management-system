export const FACILITIES_PERMISSIONS = {
  dashboardView: 'facilities.dashboard.view',
  view: 'facilities.view',
  manage: 'facilities.manage',
  restrictionView: 'facilities.restriction.view',
  restrictionRecord: 'facilities.restriction.record',
  restrictionClear: 'facilities.restriction.clear',
  availabilityManage: 'facilities.availability.manage',
} as const;

export const MAINTENANCE_PERMISSIONS = {
  dashboardView: 'maintenance.dashboard.view',
  settingsManage: 'maintenance.settings.manage',
  requestView: 'maintenance.request.view',
  requestCreate: 'maintenance.request.create',
  requestReview: 'maintenance.request.review',
  requestApprove: 'maintenance.request.approve',
  workOrderView: 'maintenance.work_order.view',
  workOrderManage: 'maintenance.work_order.manage',
  workOrderAssign: 'maintenance.work_order.assign',
  workOrderComplete: 'maintenance.work_order.complete',
  workOrderVerify: 'maintenance.work_order.verify',
  workOrderClose: 'maintenance.work_order.close',
  workOrderReopen: 'maintenance.work_order.reopen',
  preventiveManage: 'maintenance.preventive.manage',
  inspectionView: 'maintenance.inspection.view',
  inspectionPerform: 'maintenance.inspection.perform',
  materialsRequest: 'maintenance.materials.request',
  contractorManage: 'maintenance.contractor.manage',
  contractManage: 'maintenance.contract.manage',
  costView: 'maintenance.cost.view',
  costManage: 'maintenance.cost.manage',
  teamManage: 'maintenance.team.manage',
  reportView: 'maintenance.report.view',
  reportExport: 'maintenance.report.export',
  attachmentView: 'maintenance.attachment.view',
} as const;

export const FACILITIES_ADMIN_PERMISSIONS = [
  ...Object.values(FACILITIES_PERMISSIONS),
  ...Object.values(MAINTENANCE_PERMISSIONS),
] as const;

export const FACILITY_STATUSES = [
  'AVAILABLE',
  'PARTIALLY_AVAILABLE',
  'TEMPORARILY_UNAVAILABLE',
  'UNDER_MAINTENANCE',
  'RESTRICTED',
  'PERMANENTLY_CLOSED',
] as const;

export const FACILITY_TYPES = [
  'BUILDING',
  'FLOOR',
  'ZONE',
  'ROOM',
  'CLASSROOM',
  'LABORATORY',
  'LIBRARY',
  'OFFICE',
  'MEETING_ROOM',
  'PLAYGROUND',
  'SPORTS_FACILITY',
  'TOILET',
  'STORAGE',
  'KITCHEN',
  'ELECTRICAL_MECHANICAL',
  'OTHER',
] as const;

export const COMPONENT_TYPES = [
  'ELECTRICAL',
  'LIGHTING',
  'WATER',
  'PLUMBING',
  'DRAINAGE',
  'AIR_CONDITIONING',
  'VENTILATION',
  'ELEVATOR',
  'FIRE_PROTECTION',
  'FIRE_ALARM',
  'EMERGENCY_LIGHTING',
  'ACCESS_CONTROL',
  'SECURITY',
  'NETWORK',
  'GENERATOR',
  'PUMP',
  'OTHER',
] as const;

export const REQUEST_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'UNDER_REVIEW',
  'APPROVED',
  'REJECTED',
  'ASSIGNED',
  'IN_PROGRESS',
  'ON_HOLD',
  'COMPLETED',
  'VERIFIED',
  'CLOSED',
  'CANCELLED',
] as const;

export const WORK_ORDER_STATUSES = [
  'DRAFT',
  'APPROVED',
  'ASSIGNED',
  'SCHEDULED',
  'IN_PROGRESS',
  'WAITING_FOR_PARTS',
  'WAITING_FOR_SUPPLIER',
  'ON_HOLD',
  'COMPLETED',
  'AWAITING_VERIFICATION',
  'VERIFIED',
  'CLOSED',
  'CANCELLED',
] as const;

export const PREVENTIVE_FREQUENCIES = [
  'DAILY',
  'WEEKLY',
  'MONTHLY',
  'QUARTERLY',
  'SEMIANNUAL',
  'ANNUAL',
  'CUSTOM',
] as const;

export const COST_TYPES = ['LABOR', 'PARTS', 'CONTRACTOR', 'OTHER'] as const;
export const COST_STATUSES = ['ESTIMATED', 'APPROVED', 'INCURRED', 'INVOICED', 'PAID'] as const;

export const REQUEST_TRANSITIONS: Record<string, string[]> = {
  DRAFT: ['SUBMITTED', 'CANCELLED'],
  SUBMITTED: ['UNDER_REVIEW', 'APPROVED', 'REJECTED', 'CANCELLED'],
  UNDER_REVIEW: ['APPROVED', 'REJECTED', 'CANCELLED'],
  APPROVED: ['ASSIGNED', 'CANCELLED'],
  ASSIGNED: ['IN_PROGRESS', 'ON_HOLD', 'COMPLETED', 'CANCELLED'],
  IN_PROGRESS: ['ON_HOLD', 'COMPLETED', 'CANCELLED'],
  ON_HOLD: ['IN_PROGRESS', 'CANCELLED'],
  COMPLETED: ['VERIFIED'],
  VERIFIED: ['CLOSED'],
  CLOSED: [],
  REJECTED: [],
  CANCELLED: [],
};

export const WORK_ORDER_TRANSITIONS: Record<string, string[]> = {
  DRAFT: ['APPROVED', 'CANCELLED'],
  APPROVED: ['ASSIGNED', 'SCHEDULED', 'CANCELLED'],
  ASSIGNED: ['SCHEDULED', 'IN_PROGRESS', 'ON_HOLD', 'CANCELLED'],
  SCHEDULED: ['IN_PROGRESS', 'ON_HOLD', 'CANCELLED'],
  IN_PROGRESS: ['WAITING_FOR_PARTS', 'WAITING_FOR_SUPPLIER', 'ON_HOLD', 'COMPLETED'],
  WAITING_FOR_PARTS: ['IN_PROGRESS', 'ON_HOLD', 'CANCELLED'],
  WAITING_FOR_SUPPLIER: ['IN_PROGRESS', 'ON_HOLD', 'CANCELLED'],
  ON_HOLD: ['IN_PROGRESS', 'CANCELLED'],
  COMPLETED: ['AWAITING_VERIFICATION', 'VERIFIED'],
  AWAITING_VERIFICATION: ['VERIFIED', 'IN_PROGRESS'],
  VERIFIED: ['CLOSED', 'IN_PROGRESS'],
  CLOSED: [],
  CANCELLED: [],
};

export const ACTION_PERMISSION: Record<string, string> = {
  SUBMIT: MAINTENANCE_PERMISSIONS.requestCreate,
  REVIEW: MAINTENANCE_PERMISSIONS.requestReview,
  APPROVE: MAINTENANCE_PERMISSIONS.requestApprove,
  REJECT: MAINTENANCE_PERMISSIONS.requestApprove,
  CANCELLED: MAINTENANCE_PERMISSIONS.requestCreate,
  ASSIGNED: MAINTENANCE_PERMISSIONS.workOrderManage,
  IN_PROGRESS: MAINTENANCE_PERMISSIONS.workOrderManage,
  ON_HOLD: MAINTENANCE_PERMISSIONS.workOrderManage,
  COMPLETED: MAINTENANCE_PERMISSIONS.workOrderComplete,
  VERIFIED: MAINTENANCE_PERMISSIONS.workOrderVerify,
  CLOSED: MAINTENANCE_PERMISSIONS.workOrderClose,
  REOPEN: MAINTENANCE_PERMISSIONS.workOrderReopen,
  SCHEDULED: MAINTENANCE_PERMISSIONS.workOrderManage,
  APPROVED_WORK: MAINTENANCE_PERMISSIONS.workOrderManage,
  WAITING_FOR_PARTS: MAINTENANCE_PERMISSIONS.workOrderManage,
  WAITING_FOR_SUPPLIER: MAINTENANCE_PERMISSIONS.workOrderManage,
  AWAITING_VERIFICATION: MAINTENANCE_PERMISSIONS.workOrderComplete,
};

export const FREQUENCY_DAYS: Record<string, number> = {
  DAILY: 1,
  WEEKLY: 7,
  MONTHLY: 30,
  QUARTERLY: 90,
  SEMIANNUAL: 182,
  ANNUAL: 365,
};

export const DEFAULT_FACILITY_TYPES = [
  ['BUILDING', 'Building', 'مبنى', 'BUILDING'],
  ['FLOOR', 'Floor', 'طابق', 'FLOOR'],
  ['ZONE', 'Zone', 'منطقة', 'ZONE'],
  ['ROOM', 'Room', 'غرفة', 'ROOM'],
  ['CLASSROOM', 'Classroom', 'فصل دراسي', 'CLASSROOM'],
  ['LABORATORY', 'Laboratory', 'مختبر', 'LABORATORY'],
  ['LIBRARY', 'Library', 'مكتبة', 'LIBRARY'],
  ['OFFICE', 'Office', 'مكتب', 'OFFICE'],
  ['MEETING_ROOM', 'Meeting room', 'قاعة اجتماعات', 'MEETING_ROOM'],
  ['PLAYGROUND', 'Playground', 'ساحة لعب', 'PLAYGROUND'],
  ['SPORTS_FACILITY', 'Sports facility', 'منشأة رياضية', 'SPORTS_FACILITY'],
  ['TOILET', 'Toilet', 'دورة مياه', 'TOILET'],
  ['STORAGE', 'Storage area', 'مخزن', 'STORAGE'],
  ['KITCHEN', 'Kitchen or cafeteria', 'مطبخ أو كافتيريا', 'KITCHEN'],
  [
    'ELECTRICAL_MECHANICAL',
    'Electrical or mechanical room',
    'غرفة كهرباء وميكانيكا',
    'ELECTRICAL_MECHANICAL',
  ],
  ['OTHER', 'Other facility', 'منشأة أخرى', 'OTHER'],
] as const;

export const DEFAULT_MAINTENANCE_CATEGORIES = [
  ['ELECTRICAL', 'Electrical faults', 'أعطال كهربائية', false],
  ['PLUMBING', 'Plumbing problems', 'مشاكل سباكة', false],
  ['HVAC', 'Air conditioning', 'تكييف', false],
  ['FURNITURE', 'Furniture repairs', 'إصلاح أثاث', false],
  ['BUILDING', 'Building repairs', 'إصلاحات المبنى', false],
  ['EQUIPMENT', 'Equipment faults', 'أعطال معدات', false],
  ['NETWORK', 'Network and IT infrastructure', 'شبكات وتقنية معلومات', false],
  ['CLEANING', 'Cleaning and sanitation', 'تنظيف وصحة', false],
  ['SAFETY', 'Safety-related defects', 'عيوب تتعلق بالسلامة', true],
  ['OTHER', 'Other maintenance', 'صيانة أخرى', false],
] as const;

export const DEFAULT_MAINTENANCE_PRIORITIES = [
  ['EMERGENCY', 'Emergency', 'طوارئ', 1, '#b91c1c', 2],
  ['HIGH', 'High', 'عالية', 2, '#c2410c', 8],
  ['MEDIUM', 'Medium', 'متوسطة', 3, '#a16207', 24],
  ['LOW', 'Low', 'منخفضة', 4, '#15803d', 72],
] as const;
