import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { SECURITY_AUDIT_ACTIONS } from '../security/constants';
import type { AuthContext } from '../security/session';
import { parseTime } from './dates';
import type { AttendanceSettingsInput } from './schemas';
import {
  assertBranch,
  badRequest,
  configView,
  getOrCreateConfig,
  handleWriteError,
  recordAttendanceAudit,
  requireAnyPermissionForService,
  requirePermissionForService,
} from './shared';

export async function getAttendanceSettings(context: AuthContext, branchId: string) {
  requireAnyPermissionForService(context, [
    'attendance.register.view',
    'attendance.settings.manage',
  ]);
  await assertBranch(context, branchId);
  const config = await withSqliteRetry(() =>
    getOrCreateConfig(prisma, context.user.organizationId, branchId),
  );
  return configView(config);
}

export async function updateAttendanceSettings(
  context: AuthContext,
  input: AttendanceSettingsInput,
) {
  requirePermissionForService(context, 'attendance.settings.manage');
  await assertBranch(context, input.branchId);
  if (input.mode === 'PERIOD') {
    throw badRequest(
      'Period-based attendance is not available because no timetable or period model exists in the accepted schema.',
      'period_attendance_unavailable',
    );
  }
  if (
    input.schoolStartTime &&
    input.schoolEndTime &&
    parseTime(input.schoolStartTime) >= parseTime(input.schoolEndTime)
  ) {
    throw badRequest('School end time must be after school start time');
  }
  try {
    const updated = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const existing = await getOrCreateConfig(tx, context.user.organizationId, input.branchId);
        const start = input.schoolStartTime ?? existing.schoolStartTime;
        const end = input.schoolEndTime ?? existing.schoolEndTime;
        if (parseTime(start) >= parseTime(end)) {
          throw badRequest('School end time must be after school start time');
        }
        const config = await tx.attendanceConfiguration.update({
          where: {
            organizationId_branchId: {
              organizationId: context.user.organizationId,
              branchId: input.branchId,
            },
          },
          data: {
            ...(input.mode ? { mode: input.mode } : {}),
            ...(input.schoolStartTime ? { schoolStartTime: input.schoolStartTime } : {}),
            ...(input.schoolEndTime ? { schoolEndTime: input.schoolEndTime } : {}),
            ...(input.lateThresholdMinutes !== undefined
              ? { lateThresholdMinutes: input.lateThresholdMinutes }
              : {}),
            ...(input.earlyDepartureThresholdMinutes !== undefined
              ? { earlyDepartureThresholdMinutes: input.earlyDepartureThresholdMinutes }
              : {}),
            ...(input.requireCompleteRegister !== undefined
              ? { requireCompleteRegister: input.requireCompleteRegister }
              : {}),
            ...(input.allowReopen !== undefined ? { allowReopen: input.allowReopen } : {}),
            ...(input.repeatedAbsenceThreshold !== undefined
              ? { repeatedAbsenceThreshold: input.repeatedAbsenceThreshold }
              : {}),
            ...(input.consecutiveAbsenceThreshold !== undefined
              ? { consecutiveAbsenceThreshold: input.consecutiveAbsenceThreshold }
              : {}),
            ...(input.notifyGuardiansOnAbsence !== undefined
              ? { notifyGuardiansOnAbsence: input.notifyGuardiansOnAbsence }
              : {}),
            ...(input.notifyGuardiansOnLate !== undefined
              ? { notifyGuardiansOnLate: input.notifyGuardiansOnLate }
              : {}),
            ...(input.notifyGuardiansOnEarlyLeave !== undefined
              ? { notifyGuardiansOnEarlyLeave: input.notifyGuardiansOnEarlyLeave }
              : {}),
            updatedBy: context.user.id,
          },
        });
        await recordAttendanceAudit(tx, context, {
          branchId: input.branchId,
          action: SECURITY_AUDIT_ACTIONS.attendanceSettingsUpdated,
          entityType: 'AttendanceConfiguration',
          entityId: config.id,
          details: {
            mode: config.mode,
            schoolStartTime: config.schoolStartTime,
            schoolEndTime: config.schoolEndTime,
            lateThresholdMinutes: config.lateThresholdMinutes,
          },
        });
        return config;
      }),
    );
    return configView(updated);
  } catch (error) {
    handleWriteError(error, 'Attendance settings could not be updated');
  }
}
