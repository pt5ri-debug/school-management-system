export const COMMUNICATIONS_PERMISSIONS = {
  dashboardView: 'communications.dashboard.view',
  announcementView: 'communications.announcement.view',
  announcementCreate: 'communications.announcement.create',
  announcementEdit: 'communications.announcement.edit',
  announcementSubmit: 'communications.announcement.submit',
  announcementApprove: 'communications.announcement.approve',
  announcementPublish: 'communications.announcement.publish',
  announcementCancel: 'communications.announcement.cancel',
  audienceManage: 'communications.audience.manage',
  templateManage: 'communications.template.manage',
  notificationSend: 'communications.notification.send',
  reportView: 'communications.report.view',
  reportExport: 'communications.report.export',
  requestView: 'communications.request.view',
  requestCreate: 'communications.request.create',
  requestManage: 'communications.request.manage',
  requestAssign: 'communications.request.assign',
  requestRespond: 'communications.request.respond',
  eventManage: 'communications.event.manage',
  auditView: 'communications.audit.view',
  settingsManage: 'communications.settings.manage',
  attachmentView: 'communications.attachment.view',
} as const;

export const COMMUNICATIONS_ADMIN_PERMISSIONS = Object.values(COMMUNICATIONS_PERMISSIONS);

export const ANNOUNCEMENT_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'APPROVED',
  'SCHEDULED',
  'PUBLISHED',
  'EXPIRED',
  'CANCELLED',
  'ARCHIVED',
] as const;
export type AnnouncementStatus = (typeof ANNOUNCEMENT_STATUSES)[number];

export const ANNOUNCEMENT_TRANSITIONS: Record<AnnouncementStatus, AnnouncementStatus[]> = {
  DRAFT: ['SUBMITTED', 'CANCELLED'],
  SUBMITTED: ['APPROVED', 'DRAFT', 'CANCELLED'],
  APPROVED: ['SCHEDULED', 'PUBLISHED', 'CANCELLED'],
  SCHEDULED: ['PUBLISHED', 'CANCELLED'],
  PUBLISHED: ['EXPIRED', 'CANCELLED', 'ARCHIVED'],
  EXPIRED: ['ARCHIVED'],
  CANCELLED: ['ARCHIVED'],
  ARCHIVED: [],
};

export const ANNOUNCEMENT_CATEGORIES = [
  'GENERAL',
  'ACADEMIC',
  'EXAMINATION',
  'ATTENDANCE',
  'ADMINISTRATIVE',
  'FINANCIAL',
  'TRANSPORTATION',
  'LIBRARY',
  'SAFETY',
  'MAINTENANCE',
  'EVENT',
  'EMERGENCY',
] as const;

export const COMMUNICATION_PRIORITIES = ['LOW', 'NORMAL', 'HIGH', 'URGENT'] as const;
export type CommunicationPriority = (typeof COMMUNICATION_PRIORITIES)[number];

export const AUDIENCE_TARGET_TYPES = [
  'ALL_ORGANIZATION',
  'BRANCH',
  'STAGE',
  'GRADE',
  'SECTION',
  'DEPARTMENT',
  'TEACHERS',
  'EMPLOYEES',
  'STUDENTS',
  'GUARDIANS',
  'USER',
] as const;
export type AudienceTargetType = (typeof AUDIENCE_TARGET_TYPES)[number];

export const NOTIFICATION_CATEGORIES = [
  'GENERAL',
  'ANNOUNCEMENT',
  'ATTENDANCE',
  'EXAMINATION',
  'STUDENT_AFFAIRS',
  'FINANCE',
  'LIBRARY',
  'TRANSPORTATION',
  'HR',
  'PAYROLL',
  'PROCUREMENT',
  'MAINTENANCE',
  'EVENT',
  'SAFETY',
  'SECURITY',
  'SYSTEM',
] as const;
export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

export const MANDATORY_NOTIFICATION_CATEGORIES: readonly NotificationCategory[] = [
  'SAFETY',
  'SECURITY',
  'SYSTEM',
];

export const NOTIFICATION_STATUSES = ['UNREAD', 'READ', 'ARCHIVED', 'EXPIRED'] as const;

export const EVENT_STATUSES = ['DRAFT', 'PUBLISHED', 'CANCELLED', 'COMPLETED'] as const;
export type CommunicationEventStatus = (typeof EVENT_STATUSES)[number];

export const REQUEST_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'ASSIGNED',
  'IN_PROGRESS',
  'WAITING_FOR_REQUESTER',
  'RESPONDED',
  'RESOLVED',
  'CLOSED',
  'CANCELLED',
] as const;
export type CommunicationRequestStatus = (typeof REQUEST_STATUSES)[number];

export const REQUEST_TRANSITIONS: Record<CommunicationRequestStatus, CommunicationRequestStatus[]> =
  {
    DRAFT: ['SUBMITTED', 'CANCELLED'],
    SUBMITTED: ['ASSIGNED', 'IN_PROGRESS', 'CANCELLED'],
    ASSIGNED: ['IN_PROGRESS', 'WAITING_FOR_REQUESTER', 'RESPONDED', 'CANCELLED'],
    IN_PROGRESS: ['WAITING_FOR_REQUESTER', 'RESPONDED', 'RESOLVED', 'CANCELLED'],
    WAITING_FOR_REQUESTER: ['IN_PROGRESS', 'RESPONDED', 'RESOLVED', 'CANCELLED'],
    RESPONDED: ['RESOLVED', 'CLOSED', 'IN_PROGRESS', 'CANCELLED'],
    RESOLVED: ['CLOSED', 'IN_PROGRESS'],
    CLOSED: [],
    CANCELLED: [],
  };

export const REQUEST_CATEGORIES = [
  'GENERAL',
  'PARENT_INQUIRY',
  'CLARIFICATION',
  'APPOINTMENT',
  'ADMINISTRATIVE',
  'TECHNICAL_SUPPORT',
  'DOCUMENT',
] as const;

export const TEMPLATE_VARIABLES = [
  'student_name',
  'guardian_name',
  'branch_name',
  'event_date',
  'request_number',
  'examination_period',
  'record_reference',
] as const;
