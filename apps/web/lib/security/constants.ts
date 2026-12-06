export const SESSION_COOKIE = 'sms_session';
export const CSRF_COOKIE = 'sms_csrf';
export const CSRF_HEADER = 'x-csrf-token';
export const BOOTSTRAP_HEADER = 'x-bootstrap-token';

export const ADMIN_ROLE_CODE = 'administrator';
export const STAFF_ROLE_CODE = 'staff';

export const PERMISSION_ACTIONS = [
  'view',
  'create',
  'update',
  'delete',
  'approve',
  'export',
  'manage',
] as const;

export type PermissionAction = (typeof PERMISSION_ACTIONS)[number];

export interface SecurityPermissionDefinition {
  code: string;
  module: string;
  action: PermissionAction;
  nameEn: string;
  nameAr: string;
  description: string;
}

export const SECURITY_PERMISSIONS: readonly SecurityPermissionDefinition[] = [
  {
    code: 'security.user.view',
    module: 'security.user',
    action: 'view',
    nameEn: 'View users',
    nameAr: 'عرض المستخدمين',
    description: 'View users and non-secret account metadata.',
  },
  {
    code: 'security.user.create',
    module: 'security.user',
    action: 'create',
    nameEn: 'Create users',
    nameAr: 'إنشاء المستخدمين',
    description: 'Create local user accounts.',
  },
  {
    code: 'security.user.update',
    module: 'security.user',
    action: 'update',
    nameEn: 'Update users',
    nameAr: 'تحديث المستخدمين',
    description: 'Update user names and account metadata.',
  },
  {
    code: 'security.user.deactivate',
    module: 'security.user',
    action: 'manage',
    nameEn: 'Activate or deactivate users',
    nameAr: 'تنشيط أو تعطيل المستخدمين',
    description: 'Change account activation state.',
  },
  {
    code: 'security.user.manage',
    module: 'security.user',
    action: 'manage',
    nameEn: 'Manage user roles and branch access',
    nameAr: 'إدارة أدوار المستخدمين وفروعهم',
    description: 'Assign roles, branch access, and password recovery.',
  },
  {
    code: 'security.role.manage',
    module: 'security.role',
    action: 'manage',
    nameEn: 'Manage roles',
    nameAr: 'إدارة الأدوار',
    description: 'Create and update roles and their permissions.',
  },
  {
    code: 'security.session.manage',
    module: 'security.session',
    action: 'manage',
    nameEn: 'Manage sessions',
    nameAr: 'إدارة الجلسات',
    description: 'Review and revoke user sessions.',
  },
  {
    code: 'security.audit.view',
    module: 'security.audit',
    action: 'view',
    nameEn: 'View security audit',
    nameAr: 'عرض تدقيق الأمان',
    description: 'View security and administrative audit events.',
  },
  {
    code: 'organization.view',
    module: 'organization',
    action: 'view',
    nameEn: 'View organization',
    nameAr: 'عرض المؤسسة',
    description: 'View organization metadata.',
  },
  {
    code: 'branch.view',
    module: 'branch',
    action: 'view',
    nameEn: 'View branches',
    nameAr: 'عرض الفروع',
    description: 'View branches in the organization.',
  },
  {
    code: 'attachment.view',
    module: 'attachment',
    action: 'view',
    nameEn: 'View attachments',
    nameAr: 'عرض المرفقات',
    description: 'Download organization and branch attachments.',
  },
  {
    code: 'attachment.create',
    module: 'attachment',
    action: 'create',
    nameEn: 'Create attachments',
    nameAr: 'إنشاء المرفقات',
    description: 'Upload attachments in the organization or an authorized branch.',
  },
] as const;

export const SECURITY_PERMISSION_CODES = SECURITY_PERMISSIONS.map((permission) => permission.code);

export const STAFF_PERMISSION_CODES = [
  'organization.view',
  'branch.view',
  'attachment.view',
] as const;

export const SECURITY_AUDIT_ACTIONS = {
  loginSucceeded: 'auth.login_succeeded',
  loginFailed: 'auth.login_failed',
  logout: 'auth.logout',
  passwordChanged: 'auth.password_changed',
  passwordResetRequested: 'auth.password_reset_requested',
  passwordResetCompleted: 'auth.password_reset_completed',
  userCreated: 'security.user_created',
  userUpdated: 'security.user_updated',
  userActivated: 'security.user_activated',
  userDeactivated: 'security.user_deactivated',
  rolesChanged: 'security.roles_changed',
  branchesChanged: 'security.branch_access_changed',
  roleCreated: 'security.role_created',
  roleUpdated: 'security.role_updated',
  sessionRevoked: 'security.session_revoked',
  sessionsRevoked: 'security.sessions_revoked',
  bootstrap: 'security.bootstrap',
} as const;
