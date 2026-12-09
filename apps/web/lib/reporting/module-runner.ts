import 'server-only';
import type { AuthContext } from '../security/session';
import type { ReportingScope } from './shared';
import type { ReportColumn, ReportResult } from './types';
import type { ReportDefinition } from './catalog';
import { getReportDefinition } from './catalog';
import { getAttendanceReport } from '../attendance/reports';
import { getFinanceReport } from '../finance/reports';
import { generateHrReport } from '../hr/reports';
import { generatePayrollReport } from '../payroll/reports';
import { generateProcurementReport } from '../procurement/reports';
import { generateMaintenanceReport } from '../facilities/reports';
import { getTransportationReport } from '../transportation/reports';
import { runLibraryReport } from '../library/reports';
import { getCommunicationReport } from '../communications/reports';
import { getReportOverview } from '../student-affairs/reports';

type Row = Record<string, string | number | boolean | null>;

function typeOf(key: string, value: unknown): ReportColumn['type'] {
  if (/Minor$/.test(key) || /amount|cost|value|salary|gross|net|deduction/i.test(key))
    return 'money';
  if (/date|Date|At$/.test(key)) return 'date';
  if (/percent|rate|Percent/i.test(key)) return 'percent';
  if (typeof value === 'number') return 'number';
  return 'text';
}

function humanize(key: string): string {
  return key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]/g, ' ')
    .replace(/^./, (value) => value.toUpperCase());
}

function normalizeRows(
  key: string,
  result: unknown,
  fallbackTitle: string,
  fallbackTitleAr: string,
  category: ReportDefinition['category'],
  scope: ReportingScope,
): ReportResult {
  const payload = (result ?? {}) as Record<string, unknown>;
  let rawRows: unknown[] = [];
  let providedColumns: unknown[] = [];
  if (Array.isArray(payload.rows)) rawRows = payload.rows;
  if (Array.isArray(payload.columns)) providedColumns = payload.columns;
  if (rawRows.length === 0 && payload.summary && typeof payload.summary === 'object') {
    rawRows = [payload.summary];
  }
  let columns: ReportColumn[] = [];
  let rows: Row[] = [];
  if (rawRows.length > 0 && Array.isArray(rawRows[0])) {
    const keys =
      providedColumns.length > 0
        ? providedColumns.map((column) =>
            typeof column === 'string' ? column : String((column as { key?: string }).key ?? ''),
          )
        : (rawRows[0] as unknown[]).map((_, index) => `column${index + 1}`);
    columns = keys.map((columnKey) => ({
      key: columnKey,
      labelEn: humanize(columnKey),
      labelAr: humanize(columnKey),
      type: 'text',
    }));
    rows = (rawRows as unknown[][]).map((values) => {
      const row: Row = {};
      keys.forEach((columnKey, index) => {
        const value = values[index];
        row[columnKey] =
          typeof value === 'boolean' || typeof value === 'number' || typeof value === 'string'
            ? value
            : value === null || value === undefined
              ? null
              : String(value);
      });
      return row;
    });
  } else {
    const objects = rawRows.filter(
      (row): row is Record<string, unknown> =>
        Boolean(row) && typeof row === 'object' && !Array.isArray(row),
    );
    const keys =
      providedColumns.length > 0
        ? providedColumns.map((column) => {
            if (typeof column === 'string') return column;
            const value = column as {
              key?: string;
              labelEn?: string;
              label?: string;
              labelAr?: string;
            };
            return value.key ?? value.labelEn ?? value.label ?? '';
          })
        : [...new Set(objects.flatMap((row) => Object.keys(row)))];
    columns = keys.map((columnKey, index) => {
      const provided = providedColumns[index] as
        { labelEn?: string; label?: string; labelAr?: string } | undefined;
      const sample = objects[0]?.[columnKey];
      return {
        key: columnKey,
        labelEn: provided?.labelEn ?? provided?.label ?? humanize(columnKey),
        labelAr: provided?.labelAr ?? provided?.labelEn ?? provided?.label ?? humanize(columnKey),
        type: typeOf(columnKey, sample),
      };
    });
    rows = objects.map((row) => {
      const output: Row = {};
      for (const column of columns) {
        const value = row[column.key];
        output[column.key] =
          typeof value === 'boolean' || typeof value === 'number' || typeof value === 'string'
            ? value
            : value === null || value === undefined
              ? null
              : String(value);
      }
      return output;
    });
  }
  const totals: Record<string, string | number> = {};
  for (const column of columns) {
    if (column.type === 'number' || column.type === 'money') {
      totals[column.key] = rows.reduce(
        (sum, row) => sum + (typeof row[column.key] === 'number' ? (row[column.key] as number) : 0),
        0,
      );
    }
  }
  return {
    reportKey: key,
    titleEn: fallbackTitle,
    titleAr: fallbackTitleAr,
    category,
    generatedAt: new Date().toISOString(),
    scope: { ...scope, from: scope.fromKey, to: scope.toKey },
    filters: {},
    columns,
    rows,
    totals,
    notes: [
      'Values are read from the source module service; this reporting layer does not modify source records.',
      'Money values are stored in integer minor units and are never converted with a current exchange rate.',
    ],
    page: 1,
    pageSize: rows.length,
    total: rows.length,
  };
}

async function runStudentAffairs(
  context: AuthContext,
  scope: ReportingScope,
): Promise<ReportResult> {
  const overview = await getReportOverview(context, {
    branchId: scope.branchId ?? undefined,
    academicYearId: scope.academicYearId ?? undefined,
    from: scope.from,
    to: scope.to,
  });
  const rows: Row[] = [
    ...overview.students.byBranch.map((item) => ({
      section: 'Students by branch',
      group: item.branchNameEn,
      groupAr: item.branchNameAr,
      count: item.count,
    })),
    ...overview.students.byStage.map((item) => ({
      section: 'Students by stage',
      group: item.stageNameEn,
      groupAr: item.stageNameAr,
      count: item.count,
    })),
    ...overview.students.byGrade.map((item) => ({
      section: 'Students by grade',
      group: item.gradeNameEn,
      groupAr: item.gradeNameAr,
      count: item.count,
    })),
    ...overview.students.byStatus.map((item) => ({
      section: 'Students by status',
      group: item.status,
      groupAr: item.status,
      count: item.count,
    })),
    ...overview.requests.byStatus.map((item) => ({
      section: 'Requests by status',
      group: item.status,
      groupAr: item.status,
      count: item.count,
    })),
    {
      section: 'Activity',
      group: 'Transfers',
      groupAr: 'الانتقالات',
      count: overview.activity.transfers,
    },
    {
      section: 'Activity',
      group: 'Withdrawals',
      groupAr: 'الانسحاب',
      count: overview.activity.withdrawals,
    },
    {
      section: 'Activity',
      group: 'Re-admissions',
      groupAr: 'إعادة القبول',
      count: overview.activity.reAdmissions,
    },
    {
      section: 'Activity',
      group: 'Documents issued',
      groupAr: 'المستندات الصادرة',
      count: overview.activity.documentsIssued,
    },
  ];
  return {
    reportKey: 'AFFAIRS_OVERVIEW',
    titleEn: 'Student affairs overview',
    titleAr: 'ملخص شؤون الطلاب',
    category: 'STUDENT_AFFAIRS',
    generatedAt: new Date().toISOString(),
    scope: { ...scope, from: scope.fromKey, to: scope.toKey },
    filters: {},
    columns: [
      { key: 'section', labelEn: 'Section', labelAr: 'القسم', type: 'text' },
      { key: 'group', labelEn: 'Group', labelAr: 'المجموعة', type: 'text' },
      { key: 'groupAr', labelEn: 'Group (Arabic)', labelAr: 'المجموعة (عربي)', type: 'text' },
      { key: 'count', labelEn: 'Count', labelAr: 'العدد', type: 'number' },
    ],
    rows,
    totals: {
      count: rows.reduce((sum, row) => sum + (typeof row.count === 'number' ? row.count : 0), 0),
    },
    notes: ['Student affairs values are produced by the existing authorized report service.'],
    page: 1,
    pageSize: rows.length,
    total: rows.length,
  };
}

export async function runModuleReport(
  context: AuthContext,
  scope: ReportingScope,
  definition: ReportDefinition,
  filters: Record<string, string | number | boolean | null> = {},
): Promise<ReportResult> {
  const branchId = scope.branchId ?? undefined;
  const from = scope.fromKey;
  const to = scope.toKey;
  const runner = definition.runner;
  if (runner.kind === 'student-affairs') return runStudentAffairs(context, scope);
  if (runner.kind !== 'module') {
    throw new Error('Unsupported report runner');
  }
  const studentId = typeof filters.studentId === 'string' ? filters.studentId : undefined;
  const departmentId = typeof filters.departmentId === 'string' ? filters.departmentId : undefined;
  let result: unknown;
  switch (runner.module) {
    case 'attendance':
      result = await getAttendanceReport(context, {
        type: runner.report,
        branchId,
        from,
        to,
        academicYearId: scope.academicYearId ?? undefined,
        termId: scope.termId ?? undefined,
        studentId,
      } as unknown as Parameters<typeof getAttendanceReport>[1]);
      break;
    case 'finance':
      result = await getFinanceReport(context, {
        type: runner.report,
        branchId,
        from: scope.from,
        to: scope.to,
        academicYearId: scope.academicYearId ?? undefined,
      } as Parameters<typeof getFinanceReport>[1]);
      break;
    case 'hr':
      result = await generateHrReport(context, {
        report: runner.report,
        branchId,
        from,
        to,
        departmentId,
      } as Parameters<typeof generateHrReport>[1]);
      break;
    case 'payroll':
      result = await generatePayrollReport(context, {
        report: runner.report,
        branchId,
        from,
        to,
        departmentId,
      } as Parameters<typeof generatePayrollReport>[1]);
      break;
    case 'procurement':
      result = await generateProcurementReport(context, {
        report: runner.report,
        branchId,
        from,
        to,
      });
      break;
    case 'facilities':
      result = await generateMaintenanceReport(context, {
        report: runner.report as Parameters<typeof generateMaintenanceReport>[1]['report'],
        branchId,
        from,
        to,
      });
      break;
    case 'transportation':
      result = await getTransportationReport(context, {
        report: runner.report,
        branchId,
        from,
        to,
        academicYearId: scope.academicYearId ?? undefined,
      } as Parameters<typeof getTransportationReport>[1]);
      break;
    case 'library':
      result = await runLibraryReport(context, {
        type: runner.report,
        branchId,
        from,
        to,
        page: 1,
        pageSize: 100,
      } as Parameters<typeof runLibraryReport>[1]);
      break;
    case 'communications':
      result = await getCommunicationReport(context, {
        report: runner.report,
        branchId,
        from,
        to,
      });
      break;
    default:
      throw new Error('Unsupported report module');
  }
  const definitionCheck = getReportDefinition(definition.key);
  return normalizeRows(
    definition.key,
    result,
    definitionCheck?.titleEn ?? definition.titleEn,
    definitionCheck?.titleAr ?? definition.titleAr,
    definition.category,
    scope,
  );
}
