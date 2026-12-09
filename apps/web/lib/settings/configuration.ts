import 'server-only';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { getEnvironment } from '../env';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import {
  RESTORABLE_SETTING_PREFIXES,
  SETTINGS_PERMISSIONS,
  SETTING_DEFINITIONS,
  SETTING_DEFINITION_MAP,
} from './constants';
import { getTranslationStats } from './localization';
import {
  branchFieldForKey,
  organizationFieldForKey,
  restoreBranchField,
  restoreOrganizationField,
} from './organization';
import { getUserPreferences } from './preferences';
import { assertValidTimeZone } from './schemas';
import {
  dateOnly,
  parseJsonArray,
  parseJsonValue,
  requireAnyPermission,
  requirePermission,
  settingsError,
} from './shared';

export async function listConfigurationHistory(
  context: AuthContext,
  filters: {
    scope?: string;
    key?: string;
    branchId?: string;
    from?: string;
    to?: string;
    page?: number;
    pageSize?: number;
  } = {},
) {
  requirePermission(context, SETTINGS_PERMISSIONS.historyView);
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, filters.pageSize ?? 25));
  const where: Prisma.ConfigurationChangeWhereInput = {
    organizationId: context.user.organizationId,
    ...(filters.scope ? { scope: filters.scope } : {}),
    ...(filters.key ? { key: { contains: filters.key } } : {}),
    ...(filters.branchId ? { branchId: filters.branchId } : {}),
    ...(filters.from || filters.to
      ? {
          createdAt: {
            ...(filters.from ? { gte: new Date(filters.from) } : {}),
            ...(filters.to ? { lte: new Date(filters.to) } : {}),
          },
        }
      : {}),
    ...(context.allBranches ? {} : { branchId: { in: [...context.branchIds] } }),
  };
  const [items, total] = await withSqliteRetry(() =>
    Promise.all([
      prisma.configurationChange.findMany({
        where,
        include: { actor: { select: { id: true, nameEn: true, nameAr: true } } },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.configurationChange.count({ where }),
    ]),
  );
  return {
    items: items.map((item) => ({
      id: item.id,
      scope: item.scope,
      scopeId: item.scopeId,
      branchId: item.branchId,
      key: item.key,
      valueType: item.valueType,
      previousValue: parseJsonValue(item.previousValueJson),
      newValue: parseJsonValue(item.newValueJson),
      outcome: item.outcome,
      reason: item.reason,
      actor: item.actor,
      createdAt: item.createdAt.toISOString(),
    })),
    total,
    page,
    pageSize,
  };
}

export async function restoreConfigurationChange(
  context: AuthContext,
  changeId: string,
  reason: string,
) {
  requirePermission(context, SETTINGS_PERMISSIONS.restore);
  const trimmedReason = reason.trim();
  if (!trimmedReason) {
    throw settingsError(400, 'reason_required', 'A restore reason is required');
  }
  const change = await prisma.configurationChange.findFirst({
    where: { id: changeId, organizationId: context.user.organizationId },
  });
  if (!change) throw settingsError(404, 'not_found', 'Configuration change was not found');
  if (change.outcome === 'REJECTED') {
    throw settingsError(409, 'not_restorable', 'Rejected changes cannot be restored');
  }
  if (!RESTORABLE_SETTING_PREFIXES.some((prefix) => change.key.startsWith(prefix))) {
    throw settingsError(409, 'not_restorable', 'This change cannot be restored automatically');
  }
  const value = parseJsonValue(change.previousValueJson);
  if (change.scope === 'ORGANIZATION') {
    if (!organizationFieldForKey(change.key)) {
      throw settingsError(409, 'not_restorable', 'This organization setting cannot be restored');
    }
    await restoreOrganizationField(context, change.key, value, trimmedReason);
  } else if (change.scope === 'BRANCH') {
    if (!change.branchId || !branchFieldForKey(change.key)) {
      throw settingsError(409, 'not_restorable', 'This branch setting cannot be restored');
    }
    await restoreBranchField(context, change.branchId, change.key, value, trimmedReason);
  } else {
    throw settingsError(409, 'not_restorable', 'This setting scope cannot be restored');
  }
  return { restored: true, key: change.key, previousValue: value };
}

export function getSecuritySettings(context: AuthContext) {
  requirePermission(context, SETTINGS_PERMISSIONS.securityView);
  const env = getEnvironment();
  return {
    managedBy: 'environment',
    editable: false,
    requiresRestart: true,
    values: {
      sessionIdleMinutes: env.SESSION_IDLE_MINUTES,
      sessionAbsoluteHours: env.SESSION_ABSOLUTE_HOURS,
      loginMaxAttempts: env.LOGIN_MAX_ATTEMPTS,
      loginLockMinutes: env.LOGIN_LOCK_MINUTES,
      passwordMinLength: env.PASSWORD_MIN_LENGTH,
      passwordMaxLength: env.PASSWORD_MAX_LENGTH,
      passwordRequireUpper: env.PASSWORD_REQUIRE_UPPER,
      passwordRequireLower: env.PASSWORD_REQUIRE_LOWER,
      passwordRequireNumber: env.PASSWORD_REQUIRE_NUMBER,
      passwordRequireSymbol: env.PASSWORD_REQUIRE_SYMBOL,
      passwordResetTokenMinutes: env.PASSWORD_RESET_TOKEN_MINUTES,
      sessionCookieSecure: env.SESSION_COOKIE_SECURE,
      appOriginConfigured: Boolean(env.APP_ORIGIN),
    },
    note: 'Security values are loaded from environment variables. Change them on the host and restart the application; they are never stored in the database or exposed through the browser.',
  };
}

interface BackupManifest {
  formatVersion?: number;
  createdAt?: string;
  databaseBytes?: number;
  databaseSha256?: string;
  uploadFiles?: number;
  uploadBytes?: number;
  retentionDays?: number;
}

export async function getBackupStatus(context: AuthContext) {
  requireAnyPermission(context, [
    SETTINGS_PERMISSIONS.backupView,
    SETTINGS_PERMISSIONS.backupManage,
  ]);
  const env = getEnvironment();
  const backupDir = path.resolve(process.cwd(), env.BACKUP_DIR);
  const result = {
    configured: true,
    retentionDays: env.BACKUP_RETENTION_DAYS,
    status: 'UNKNOWN' as 'UNKNOWN' | 'AVAILABLE' | 'EMPTY' | 'UNREADABLE',
    lastBackupAt: null as string | null,
    lastManifest: null as BackupManifest | null,
    backupCount: 0,
    verification: 'NOT_CHECKED',
    guidance:
      'Backups are created by the Windows scheduled task or npm run backup. Run npm run verify:backup to verify the latest backup hash and integrity.',
  };
  try {
    const entries = await fs.readdir(backupDir, { withFileTypes: true });
    const folders = entries
      .filter((entry) => entry.isDirectory() && /^\d{8}-\d{6}(?:-\d+)?$/.test(entry.name))
      .map((entry) => entry.name)
      .sort()
      .reverse();
    result.backupCount = folders.length;
    if (folders.length === 0) {
      result.status = 'EMPTY';
      return result;
    }
    const manifestPath = path.join(backupDir, folders[0] ?? '', 'manifest.json');
    const raw = await fs.readFile(manifestPath, 'utf8');
    const manifest = JSON.parse(raw) as BackupManifest;
    result.status = 'AVAILABLE';
    result.lastBackupAt = manifest.createdAt ?? null;
    result.lastManifest = {
      formatVersion: manifest.formatVersion,
      createdAt: manifest.createdAt,
      databaseBytes: manifest.databaseBytes,
      uploadFiles: manifest.uploadFiles,
      uploadBytes: manifest.uploadBytes,
      retentionDays: manifest.retentionDays,
    };
    return result;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      result.status = 'EMPTY';
      return result;
    }
    result.status = 'UNREADABLE';
    return result;
  }
}

const MODULE_SETTINGS = [
  {
    key: 'organization',
    nameEn: 'Organization and branches',
    nameAr: 'المؤسسة والفروع',
    path: '/admin/school',
    settingsPath: '/admin/settings/organization',
    owner: 'settings',
    noteEn: 'Identity, contact, branding, regional display, and printing defaults.',
    noteAr: 'الهوية والتواصل والهوية البصرية والعرض الإقليمي وإعدادات الطباعة.',
  },
  {
    key: 'academic',
    nameEn: 'Academic structure',
    nameAr: 'الهيكل الأكاديمي',
    path: '/admin/academic-settings',
    settingsPath: '/admin/academic-settings',
    owner: 'academic',
    noteEn: 'Academic years, terms, stages, grades, classrooms, and calendar.',
    noteAr: 'الأعوام الدراسية والفصول والمراحل والصفوف والفصول الدراسية والتقويم.',
  },
  {
    key: 'admissions',
    nameEn: 'Admissions',
    nameAr: 'القبول والتسجيل',
    path: '/admin/admission-settings',
    settingsPath: '/admin/admission-settings',
    owner: 'admissions',
    noteEn: 'Admission numbering, document categories, and enrollment policy.',
    noteAr: 'ترقيم القبول وتصنيفات المستندات وسياسة التسجيل.',
  },
  {
    key: 'attendance',
    nameEn: 'Attendance',
    nameAr: 'الحضور',
    path: '/admin/attendance/settings',
    settingsPath: '/admin/attendance/settings',
    owner: 'attendance',
    noteEn: 'Daily attendance windows, late rules, excuse policy, and notifications.',
    noteAr: 'أوقات الحضور اليومي وقواعد التأخر وسياسة الأعذار والإشعارات.',
  },
  {
    key: 'exams',
    nameEn: 'Examinations',
    nameAr: 'الاختبارات',
    path: '/admin/exams/settings',
    settingsPath: '/admin/exams/settings',
    owner: 'exams',
    noteEn: 'Subjects, grading scales, periods, categories, and result publication.',
    noteAr: 'المواد ومقاييس الدرجات والفترات والفئات ونشر النتائج.',
  },
  {
    key: 'finance',
    nameEn: 'Finance',
    nameAr: 'المالية',
    path: '/admin/finance/settings',
    settingsPath: '/admin/finance/settings',
    owner: 'finance',
    noteEn: 'Currency, numbering, fees, payment methods, and financial policy.',
    noteAr: 'العملة والترقيم والرسوم وطرق الدفع والسياسة المالية.',
  },
  {
    key: 'library',
    nameEn: 'Library',
    nameAr: 'المكتبة',
    path: '/admin/library/settings',
    settingsPath: '/admin/library/settings',
    owner: 'library',
    noteEn: 'Branch library policy, borrowing limits, fines, and reservations.',
    noteAr: 'سياسة مكتبة الفرع وحدود الاستعارة والغرامات والحجوزات.',
  },
  {
    key: 'transportation',
    nameEn: 'Transportation',
    nameAr: 'النقل',
    path: '/admin/transportation/settings',
    settingsPath: '/admin/transportation/settings',
    owner: 'transportation',
    noteEn: 'Service days, periods, capacity, fees, and vehicle policy.',
    noteAr: 'أيام الخدمة والفترات والسعة والرسوم وسياسة المركبات.',
  },
  {
    key: 'hr',
    nameEn: 'Human resources',
    nameAr: 'الموارد البشرية',
    path: '/admin/hr/settings',
    settingsPath: '/admin/hr/settings',
    owner: 'hr',
    noteEn: 'Employee numbering, departments, leave, attendance, and evaluation policy.',
    noteAr: 'ترقيم الموظفين والأقسام والإجازات والحضور وسياسة التقييم.',
  },
  {
    key: 'documents',
    nameEn: 'Documents',
    nameAr: 'المستندات',
    path: '/admin/documents/settings',
    settingsPath: '/admin/documents/settings',
    owner: 'documents',
    noteEn: 'Document categories, numbering, retention, and access policy.',
    noteAr: 'تصنيفات المستندات والترقيم والاحتفاظ وسياسة الوصول.',
  },
  {
    key: 'communications',
    nameEn: 'Communications',
    nameAr: 'التواصل',
    path: '/admin/communications',
    settingsPath: '/admin/communications/settings',
    owner: 'communications',
    noteEn: 'Announcement approval, request policy, retention, and notification preferences.',
    noteAr: 'اعتماد الإعلانات وسياسة الطلبات والاحتفاظ وتفضيلات الإشعارات.',
  },
  {
    key: 'reporting',
    nameEn: 'Reporting',
    nameAr: 'التقارير',
    path: '/admin/reporting',
    settingsPath: '/admin/reporting',
    owner: 'reporting',
    noteEn: 'Report definitions, schedules, exports, and dashboard preferences.',
    noteAr: 'تعريفات التقارير والجداول والتصدير وتفضيلات لوحة المعلومات.',
  },
] as const;

export function getModulesOverview(context: AuthContext) {
  requirePermission(context, SETTINGS_PERMISSIONS.moduleView);
  return {
    modules: MODULE_SETTINGS,
    noteEn:
      'Each module owns its business settings. This page links to the owning module and does not create a second settings store.',
    noteAr:
      'كل وحدة تملك إعداداتها التشغيلية. تربط هذه الصفحة بالوحدة المالكة ولا تنشئ مخزناً ثانياً للإعدادات.',
  };
}

export function getSettingsCatalog(context: AuthContext) {
  requireAnyPermission(context, [
    SETTINGS_PERMISSIONS.organizationView,
    SETTINGS_PERMISSIONS.moduleView,
    SETTINGS_PERMISSIONS.dashboardView,
  ]);
  return SETTING_DEFINITIONS.map((entry) => ({
    ...entry,
    defaultValue: entry.securitySensitive ? null : entry.defaultValue,
  }));
}

export async function getConfigurationValidation(context: AuthContext) {
  requireAnyPermission(context, [
    SETTINGS_PERMISSIONS.organizationView,
    SETTINGS_PERMISSIONS.dashboardView,
  ]);
  const [organization, branches, activeYear, enabledCurrencies, numberingCount, translations] =
    await withSqliteRetry(() =>
      Promise.all([
        prisma.organization.findUniqueOrThrow({ where: { id: context.user.organizationId } }),
        prisma.branch.findMany({
          where: {
            organizationId: context.user.organizationId,
            ...(context.allBranches ? {} : { id: { in: [...context.branchIds] } }),
          },
          select: { id: true, code: true, workingDaysJson: true, isActive: true },
        }),
        prisma.academicYear.findFirst({
          where: { organizationId: context.user.organizationId, isActive: true },
          select: { id: true, name: true },
        }),
        prisma.organizationCurrency.count({
          where: { organizationId: context.user.organizationId, isEnabled: true },
        }),
        prisma.numberingScheme.count({
          where: {
            organizationId: context.user.organizationId,
            isActive: true,
            ...(context.allBranches
              ? {}
              : { OR: [{ branchId: null }, { branchId: { in: [...context.branchIds] } }] }),
          },
        }),
        getTranslationStats(context.user.organizationId),
      ]),
    );
  const issues: Array<{
    severity: 'error' | 'warning' | 'info';
    key: string;
    messageEn: string;
    messageAr: string;
  }> = [];
  if (!organization.nameEn.trim() || !organization.nameAr.trim()) {
    issues.push({
      severity: 'error',
      key: 'organization.name',
      messageEn: 'Both Arabic and English organization names are required.',
      messageAr: 'اسم المؤسسة بالعربية والإنجليزية مطلوبان.',
    });
  }
  const supportedLocales = parseJsonArray(organization.supportedLocalesJson);
  if (!supportedLocales.includes(organization.defaultLocale)) {
    issues.push({
      severity: 'error',
      key: 'localization.defaultLocale',
      messageEn: 'The default language must be included in supported languages.',
      messageAr: 'يجب أن تكون اللغة الافتراضية ضمن اللغات المدعومة.',
    });
  }
  if (!assertValidTimeZone(organization.timeZone)) {
    issues.push({
      severity: 'error',
      key: 'regional.timeZone',
      messageEn: 'The configured time zone is not recognized.',
      messageAr: 'المنطقة الزمنية المكوّنة غير معروفة.',
    });
  }
  if (branches.length === 0) {
    issues.push({
      severity: 'error',
      key: 'branch.missing',
      messageEn: 'At least one branch is required before operational use.',
      messageAr: 'يلزم وجود فرع واحد على الأقل قبل التشغيل.',
    });
  }
  if (branches.length > 0 && branches.every((branch) => !branch.isActive)) {
    issues.push({
      severity: 'error',
      key: 'branch.inactive',
      messageEn: 'No active branch is available.',
      messageAr: 'لا يوجد فرع نشط متاح.',
    });
  }
  for (const branch of branches) {
    let workingDays: unknown = [];
    try {
      workingDays = JSON.parse(branch.workingDaysJson);
    } catch {
      workingDays = [];
    }
    if (!Array.isArray(workingDays) || workingDays.length === 0) {
      issues.push({
        severity: 'warning',
        key: `branch.${branch.code}.workingDays`,
        messageEn: `Branch ${branch.code} has no working days configured.`,
        messageAr: `الفرع ${branch.code} لا يحتوي على أيام عمل مكوّنة.`,
      });
    }
  }
  if (!activeYear) {
    issues.push({
      severity: 'error',
      key: 'academic.activeYear',
      messageEn: 'No active academic year is configured.',
      messageAr: 'لا يوجد عام دراسي نشط مكوّن.',
    });
  }
  if (enabledCurrencies === 0) {
    issues.push({
      severity: 'error',
      key: 'currency.enabled',
      messageEn: 'No enabled currency is configured.',
      messageAr: 'لا توجد عملة مفعّلة مكوّنة.',
    });
  }
  if (!organization.logoAttachmentId) {
    issues.push({
      severity: 'info',
      key: 'branding.logo',
      messageEn: 'No organization logo is uploaded. Printed reports use text headers.',
      messageAr: 'لم يتم رفع شعار للمؤسسة. تستخدم التقارير المطبوعة ترويسات نصية.',
    });
  }
  if (!organization.printHeaderEn && !organization.printHeaderAr) {
    issues.push({
      severity: 'warning',
      key: 'printing.header',
      messageEn: 'No default print header is configured.',
      messageAr: 'لم يتم تكوين ترويسة طباعة افتراضية.',
    });
  }
  if (numberingCount === 0) {
    issues.push({
      severity: 'info',
      key: 'numbering.missing',
      messageEn: 'No central numbering scheme is configured yet.',
      messageAr: 'لم يتم تكوين أي مخطط ترقيم مركزي بعد.',
    });
  }
  if (!translations.builtIn.complete) {
    issues.push({
      severity: 'warning',
      key: 'localization.dictionary',
      messageEn: 'Built-in Arabic and English dictionaries do not have identical key coverage.',
      messageAr: 'قواميس العربية والإنجليزية المضمنة لا تملك تغطية مفاتيح متطابقة.',
    });
  }
  return {
    issues,
    counts: {
      branches: branches.length,
      activeBranches: branches.filter((branch) => branch.isActive).length,
      activeAcademicYear: activeYear?.name ?? null,
      enabledCurrencies,
      numberingSchemes: numberingCount,
      translationOverrides: translations.overrides.reduce((sum, row) => sum + row.count, 0),
    },
  };
}

export async function getSettingsDashboard(context: AuthContext) {
  requirePermission(context, SETTINGS_PERMISSIONS.dashboardView);
  const [organization, branches, activeYear, enabledCurrencies, numberingCount, translations] =
    await withSqliteRetry(() =>
      Promise.all([
        prisma.organization.findUniqueOrThrow({ where: { id: context.user.organizationId } }),
        prisma.branch.findMany({
          where: {
            organizationId: context.user.organizationId,
            ...(context.allBranches ? {} : { id: { in: [...context.branchIds] } }),
          },
          select: { id: true, code: true, isActive: true },
        }),
        prisma.academicYear.findFirst({
          where: { organizationId: context.user.organizationId, isActive: true },
          select: { id: true, name: true, startsOn: true, endsOn: true },
        }),
        prisma.organizationCurrency.count({
          where: { organizationId: context.user.organizationId, isEnabled: true },
        }),
        prisma.numberingScheme.count({
          where: {
            organizationId: context.user.organizationId,
            isActive: true,
            ...(context.allBranches
              ? {}
              : { OR: [{ branchId: null }, { branchId: { in: [...context.branchIds] } }] }),
          },
        }),
        getTranslationStats(context.user.organizationId),
      ]),
    );
  const validation = await getConfigurationValidation(context);
  const recentChanges = hasPermission(context, SETTINGS_PERMISSIONS.historyView)
    ? await withSqliteRetry(() =>
        prisma.configurationChange.findMany({
          where: {
            organizationId: context.user.organizationId,
            ...(context.allBranches ? {} : { branchId: { in: [...context.branchIds] } }),
          },
          orderBy: { createdAt: 'desc' },
          take: 5,
          select: {
            id: true,
            key: true,
            outcome: true,
            createdAt: true,
            actor: { select: { nameEn: true, nameAr: true } },
          },
        }),
      )
    : [];
  const backup = hasPermission(context, SETTINGS_PERMISSIONS.backupView)
    ? await getBackupStatus(context)
    : null;
  const preferences = await getUserPreferences(context);
  return {
    organization: {
      nameEn: organization.nameEn,
      nameAr: organization.nameAr,
      slug: organization.slug,
      defaultLocale: organization.defaultLocale,
      supportedLocales: parseJsonArray(organization.supportedLocalesJson),
      timeZone: organization.timeZone,
      baseCurrencyCode: organization.baseCurrencyCode,
      currencyPrecision: organization.currencyPrecision,
    },
    counts: {
      branches: branches.length,
      activeBranches: branches.filter((branch) => branch.isActive).length,
      activeAcademicYear: activeYear?.name ?? null,
      activeAcademicYearEndsOn: dateOnly(activeYear?.endsOn ?? null),
      enabledCurrencies,
      numberingSchemes: numberingCount,
      translationOverrides: translations.overrides.reduce((sum, row) => sum + row.count, 0),
    },
    validation,
    recentChanges: recentChanges.map((change) => ({
      id: change.id,
      key: change.key,
      outcome: change.outcome,
      actor: change.actor,
      createdAt: change.createdAt.toISOString(),
    })),
    backup,
    preferences,
    capabilities: {
      canEditOrganization: hasPermission(context, SETTINGS_PERMISSIONS.organizationEdit),
      canManageLanguages: hasPermission(context, SETTINGS_PERMISSIONS.languageManage),
      canManageTranslations: hasPermission(context, SETTINGS_PERMISSIONS.translationManage),
      canManageRegional: hasPermission(context, SETTINGS_PERMISSIONS.regionalManage),
      canManageCurrency: hasPermission(context, SETTINGS_PERMISSIONS.currencyManage),
      canManageNumbering: hasPermission(context, SETTINGS_PERMISSIONS.numberingManage),
      canManageReference: hasPermission(context, SETTINGS_PERMISSIONS.referenceManage),
      canManagePrinting: hasPermission(context, SETTINGS_PERMISSIONS.printingManage),
      canViewSecurity: hasPermission(context, SETTINGS_PERMISSIONS.securityView),
      canViewBackup: hasPermission(context, SETTINGS_PERMISSIONS.backupView),
      canViewHistory: hasPermission(context, SETTINGS_PERMISSIONS.historyView),
      canRestore: hasPermission(context, SETTINGS_PERMISSIONS.restore),
      canImport: hasPermission(context, SETTINGS_PERMISSIONS.import),
      canExport: hasPermission(context, SETTINGS_PERMISSIONS.export),
      canEditBranches: hasPermission(context, SETTINGS_PERMISSIONS.branchEdit),
      canManageBranding: hasPermission(context, SETTINGS_PERMISSIONS.brandingManage),
    },
  };
}

export function definitionForKey(key: string) {
  return SETTING_DEFINITION_MAP.get(key) ?? null;
}
