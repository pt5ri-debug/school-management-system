import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import { accessibleBranchIds } from './shared';

export async function getFinanceOptions(context: AuthContext) {
  const branchIds = await accessibleBranchIds(context);
  const [
    branches,
    years,
    stages,
    grades,
    sections,
    students,
    categories,
    items,
    methods,
    currencies,
  ] = await Promise.all([
    withSqliteRetry(() =>
      prisma.branch.findMany({
        where: { organizationId: context.user.organizationId, id: { in: branchIds } },
        orderBy: { code: 'asc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.academicYear.findMany({
        where: { organizationId: context.user.organizationId },
        orderBy: { startsOn: 'desc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.educationalStage.findMany({
        where: { organizationId: context.user.organizationId, isActive: true },
        orderBy: { code: 'asc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.grade.findMany({
        where: { organizationId: context.user.organizationId, isActive: true },
        orderBy: { code: 'asc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.section.findMany({
        where: { organizationId: context.user.organizationId, status: 'ACTIVE' },
        orderBy: { nameEn: 'asc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.student.findMany({
        where: { organizationId: context.user.organizationId, status: 'ACTIVE' },
        include: { personProfile: true, branch: true },
        orderBy: { studentNumber: 'asc' },
        take: 300,
      }),
    ),
    withSqliteRetry(() =>
      prisma.feeCategory.findMany({
        where: { organizationId: context.user.organizationId, isActive: true },
        orderBy: { code: 'asc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.feeItem.findMany({
        where: { organizationId: context.user.organizationId, isActive: true },
        include: { category: true },
        orderBy: { code: 'asc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.paymentMethod.findMany({
        where: { organizationId: context.user.organizationId, isActive: true },
        orderBy: { code: 'asc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.organizationCurrency.findMany({
        where: { organizationId: context.user.organizationId, isEnabled: true },
        include: { currency: true },
        orderBy: { currencyCode: 'asc' },
      }),
    ),
  ]);
  return {
    branches,
    years,
    stages,
    grades,
    sections,
    students,
    categories,
    items,
    methods,
    currencies,
  };
}

export type FinanceOptions = Awaited<ReturnType<typeof getFinanceOptions>>;

export function branchOptions(options: FinanceOptions, locale: 'en' | 'ar') {
  return options.branches.map((branch) => ({
    value: branch.id,
    label: locale === 'ar' ? branch.nameAr : branch.nameEn,
  }));
}

export function yearOptions(options: FinanceOptions) {
  return options.years.map((year) => ({ value: year.id, label: year.name }));
}

export function stageOptions(options: FinanceOptions, locale: 'en' | 'ar') {
  return options.stages.map((stage) => ({
    value: stage.id,
    label: locale === 'ar' ? stage.nameAr : stage.nameEn,
  }));
}

export function gradeOptions(options: FinanceOptions, locale: 'en' | 'ar') {
  return options.grades.map((grade) => ({
    value: grade.id,
    label: locale === 'ar' ? grade.nameAr : grade.nameEn,
  }));
}

export function sectionOptions(options: FinanceOptions, locale: 'en' | 'ar') {
  return options.sections.map((section) => ({
    value: section.id,
    label: locale === 'ar' ? section.nameAr : section.nameEn,
  }));
}

export function studentOptions(options: FinanceOptions, locale: 'en' | 'ar') {
  return options.students.map((student) => ({
    value: student.id,
    label: `${student.studentNumber} — ${locale === 'ar' ? student.personProfile.nameAr : student.personProfile.nameEn}`,
  }));
}

export function categoryOptions(options: FinanceOptions, locale: 'en' | 'ar') {
  return options.categories.map((category) => ({
    value: category.id,
    label: locale === 'ar' ? category.nameAr : category.nameEn,
  }));
}

export function itemOptions(options: FinanceOptions, locale: 'en' | 'ar') {
  return options.items.map((item) => ({
    value: item.id,
    label: `${locale === 'ar' ? item.nameAr : item.nameEn} (${item.code})`,
  }));
}

export function methodOptions(options: FinanceOptions, locale: 'en' | 'ar') {
  return options.methods.map((method) => ({
    value: method.id,
    label: locale === 'ar' ? method.nameAr : method.nameEn,
  }));
}

export function currencyOptions(options: FinanceOptions) {
  return options.currencies.map((entry) => ({
    value: entry.currency.code,
    label: `${entry.currency.code} — ${entry.currency.nameEn}`,
  }));
}
