import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import type { ReportingScope } from './shared';
import type { ReportColumn, ReportResult } from './types';

type Row = Record<string, string | number | boolean | null>;

function columns(entries: Array<[string, string, string, ReportColumn['type']?]>): ReportColumn[] {
  return entries.map(([key, labelEn, labelAr, type]) => ({
    key,
    labelEn,
    labelAr,
    type: type ?? 'text',
  }));
}

async function publishedBatchIds(
  context: AuthContext,
  scope: ReportingScope,
): Promise<{
  ids: string[];
  batches: Array<{ id: string; code: string; nameEn: string; nameAr: string }>;
}> {
  const batches = await withSqliteRetry(() =>
    prisma.resultBatch.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: { in: scope.branchIds },
        status: { in: ['PUBLISHED', 'LOCKED'] },
        publishedAt: { gte: scope.from, lte: scope.to },
        ...(scope.academicYearId ? { academicYearId: scope.academicYearId } : {}),
        ...(scope.termId ? { termId: scope.termId } : {}),
      },
      select: { id: true, code: true, nameEn: true, nameAr: true },
      take: 500,
      orderBy: { publishedAt: 'desc' },
    }),
  );
  return { ids: batches.map((batch) => batch.id), batches };
}

function result(
  key: string,
  titleEn: string,
  titleAr: string,
  scope: ReportingScope,
  columnsValue: ReportColumn[],
  rows: Row[],
  totals: Record<string, string | number> = {},
  notes: string[] = [],
): ReportResult {
  return {
    reportKey: key,
    titleEn,
    titleAr,
    category: 'EXAMS',
    generatedAt: new Date().toISOString(),
    scope: { ...scope, from: scope.fromKey, to: scope.toKey },
    filters: {},
    columns: columnsValue,
    rows,
    totals,
    notes: [
      'Only result batches with status PUBLISHED or LOCKED and a publication timestamp in range are included.',
      ...notes,
    ],
    page: 1,
    pageSize: rows.length,
    total: rows.length,
  };
}

export async function runExamReport(
  context: AuthContext,
  scope: ReportingScope,
  report: string,
): Promise<ReportResult> {
  const { ids, batches } = await publishedBatchIds(context, scope);
  if (ids.length === 0) {
    return result(
      `EXAM_${report}`,
      'Examination report',
      'تقرير الاختبارات',
      scope,
      columns([['batch', 'Result batch', 'دفعة النتائج']]),
      [],
      {},
      ['No published result batches matched the selected scope.'],
    );
  }
  if (report === 'exam-results') {
    const students = await withSqliteRetry(() =>
      prisma.resultBatchStudent.findMany({
        where: { organizationId: context.user.organizationId, batchId: { in: ids } },
        select: { batchId: true, percentageBasisPoints: true, isPass: true },
        take: 5000,
      }),
    );
    const rows = batches.map((batch) => {
      const list = students.filter((student) => student.batchId === batch.id);
      const percentages = list
        .map((student) => student.percentageBasisPoints)
        .filter((value): value is number => typeof value === 'number');
      return {
        batch: batch.code,
        nameEn: batch.nameEn,
        nameAr: batch.nameAr,
        students: list.length,
        pass: list.filter((student) => student.isPass === true).length,
        fail: list.filter((student) => student.isPass === false).length,
        averagePercent:
          percentages.length > 0
            ? Number(
                (
                  percentages.reduce((sum, value) => sum + value, 0) /
                  percentages.length /
                  100
                ).toFixed(2),
              )
            : 0,
      };
    });
    return result(
      'EXAM_RESULTS',
      'Examination results',
      'نتائج الاختبارات',
      scope,
      columns([
        ['batch', 'Batch code', 'رمز الدفعة'],
        ['nameEn', 'Batch name (English)', 'اسم الدفعة (إنجليزي)'],
        ['nameAr', 'Batch name (Arabic)', 'اسم الدفعة (عربي)'],
        ['students', 'Students', 'الطلاب', 'number'],
        ['pass', 'Pass', 'ناجح', 'number'],
        ['fail', 'Fail', 'راسب', 'number'],
        ['averagePercent', 'Average %', 'المتوسط %', 'percent'],
      ]),
      rows,
      { students: rows.reduce((sum, row) => sum + row.students, 0) },
    );
  }
  if (report === 'subject-performance') {
    const subjects = await withSqliteRetry(() =>
      prisma.resultBatchSubject.findMany({
        where: { organizationId: context.user.organizationId, batchId: { in: ids } },
        take: 5000,
      }),
    );
    const subjectIds = [...new Set(subjects.map((item) => item.subjectId))];
    const subjectRows = await withSqliteRetry(() =>
      prisma.subject.findMany({
        where: { organizationId: context.user.organizationId, id: { in: subjectIds } },
        select: { id: true, nameEn: true, nameAr: true },
      }),
    );
    const subjectNames = new Map(subjectRows.map((item) => [item.id, item]));
    const groups = new Map<
      string,
      { nameEn: string; nameAr: string; values: number[]; pass: number; fail: number }
    >();
    for (const item of subjects) {
      const subject = subjectNames.get(item.subjectId);
      const group = groups.get(item.subjectId) ?? {
        nameEn: subject?.nameEn ?? '',
        nameAr: subject?.nameAr ?? '',
        values: [],
        pass: 0,
        fail: 0,
      };
      if (typeof item.weightedPercentageBasisPoints === 'number') {
        group.values.push(item.weightedPercentageBasisPoints);
      }
      if (item.isPass === true) group.pass += 1;
      if (item.isPass === false) group.fail += 1;
      groups.set(item.subjectId, group);
    }
    const rows = [...groups.values()]
      .map((group) => ({
        subjectEn: group.nameEn,
        subjectAr: group.nameAr,
        records: group.values.length + group.pass + group.fail,
        pass: group.pass,
        fail: group.fail,
        averagePercent:
          group.values.length > 0
            ? Number(
                (
                  group.values.reduce((sum, value) => sum + value, 0) /
                  group.values.length /
                  100
                ).toFixed(2),
              )
            : 0,
      }))
      .sort((left, right) => right.averagePercent - left.averagePercent);
    return result(
      'SUBJECT_PERFORMANCE',
      'Subject performance',
      'أداء المواد',
      scope,
      columns([
        ['subjectEn', 'Subject (English)', 'المادة (إنجليزي)'],
        ['subjectAr', 'Subject (Arabic)', 'المادة (عربي)'],
        ['records', 'Records', 'السجلات', 'number'],
        ['pass', 'Pass', 'ناجح', 'number'],
        ['fail', 'Fail', 'راسب', 'number'],
        ['averagePercent', 'Average %', 'المتوسط %', 'percent'],
      ]),
      rows,
    );
  }
  if (report === 'grade-distribution') {
    const students = await withSqliteRetry(() =>
      prisma.resultBatchStudent.findMany({
        where: { organizationId: context.user.organizationId, batchId: { in: ids } },
        select: { gradeLabelEn: true, gradeLabelAr: true },
        take: 5000,
      }),
    );
    const groups = new Map<string, { nameEn: string; nameAr: string; count: number }>();
    for (const student of students) {
      const key = `${student.gradeLabelEn ?? ''}|${student.gradeLabelAr ?? ''}`;
      const group = groups.get(key) ?? {
        nameEn: student.gradeLabelEn ?? 'Not assigned',
        nameAr: student.gradeLabelAr ?? 'غير محدد',
        count: 0,
      };
      group.count += 1;
      groups.set(key, group);
    }
    const rows = [...groups.values()].sort((left, right) => right.count - left.count);
    return result(
      'GRADE_DISTRIBUTION',
      'Grade distribution',
      'توزيع الدرجات',
      scope,
      columns([
        ['nameEn', 'Grade (English)', 'التقدير (إنجليزي)'],
        ['nameAr', 'Grade (Arabic)', 'التقدير (عربي)'],
        ['count', 'Students', 'الطلاب', 'number'],
      ]),
      rows,
      { students: rows.reduce((sum, row) => sum + row.count, 0) },
    );
  }
  const students = await withSqliteRetry(() =>
    prisma.resultBatchStudent.findMany({
      where: { organizationId: context.user.organizationId, batchId: { in: ids } },
      select: { isPass: true },
      take: 5000,
    }),
  );
  const pass = students.filter((student) => student.isPass === true).length;
  const fail = students.filter((student) => student.isPass === false).length;
  const unset = students.length - pass - fail;
  return result(
    'PASS_FAIL',
    'Pass and fail statistics',
    'إحصاءات النجاح والرسوب',
    scope,
    columns([
      ['outcome', 'Outcome', 'النتيجة'],
      ['students', 'Students', 'الطلاب', 'number'],
    ]),
    [
      { outcome: 'PASS', students: pass },
      { outcome: 'FAIL', students: fail },
      { outcome: 'NOT_SET', students: unset },
    ],
    { students: students.length },
  );
}
