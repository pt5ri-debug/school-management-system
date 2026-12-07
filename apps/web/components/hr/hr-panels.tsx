'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { Dictionary } from '@sms/i18n';
import type { HrPageOptions } from '@/lib/hr/page-options';
import {
  HrActionForm,
  HrPanel,
  HrTable,
  HrUploadForm,
  StatCard,
  StatusPill,
  employeeLabel,
  isoDate,
  isoDateTime,
  labelName,
  useHrFetch,
} from './hr-ui';

type Locale = 'en' | 'ar';
type T = Dictionary['admin']['hr'];
type Row = Record<string, unknown>;
type Permissions = Record<string, boolean>;

function text(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value);
}

function record(value: unknown): Row {
  return value && typeof value === 'object' ? (value as Row) : {};
}

function records(value: unknown): Row[] {
  return Array.isArray(value) ? value.map((item) => record(item)) : [];
}

function child(row: Row, key: string): Row {
  return record(row[key]);
}

function childRecords(row: Row, key: string): Row[] {
  return records(row[key]);
}

function optionList(rows: Row[], locale: Locale): Array<{ value: string; label: string }> {
  return rows.map((row) => ({
    value: text(row['id']),
    label: labelName({ nameEn: text(row['nameEn']), nameAr: text(row['nameAr']) }, locale),
  }));
}

function employeeOptions(rows: Row[], locale: Locale) {
  return rows.map((row) => ({
    value: text(row['id']),
    label: employeeLabel(
      {
        employeeNumber: text(row['employeeNumber']),
        nameEn: text(row['nameEn']),
        nameAr: text(row['nameAr']),
      },
      locale,
    ),
  }));
}

function branchName(row: Row, locale: Locale): string {
  return labelName({ nameEn: text(row['nameEn']), nameAr: text(row['nameAr']) }, locale);
}

export type HrPanelProps = {
  locale: Locale;
  t: T;
  options: HrPageOptions;
  csrfToken: string;
  permissions: Permissions;
  dashboard?: Row;
};

export function OverviewPanel({ locale, t, dashboard }: HrPanelProps) {
  const data = dashboard ?? {};
  const byStatus = records(data['byStatus']);
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t.dashboard.employees} value={text(data['employees'])} />
        <StatCard label={t.dashboard.departments} value={text(data['departments'])} />
        <StatCard label={t.dashboard.jobTitles} value={text(data['jobTitles'])} />
        <StatCard label={t.dashboard.expiringContracts} value={text(data['expiringContracts'])} />
        <StatCard label={t.dashboard.pendingLeaves} value={text(data['pendingLeaves'])} />
        <StatCard label={t.dashboard.pendingCorrections} value={text(data['pendingCorrections'])} />
        <StatCard label={t.dashboard.pendingRequests} value={text(data['pendingRequests'])} />
        <StatCard label={t.dashboard.openEvaluations} value={text(data['openEvaluations'])} />
        <StatCard label={t.dashboard.upcomingTraining} value={text(data['upcomingTraining'])} />
      </div>
      <HrPanel title={t.dashboard.byStatus}>
        <HrTable
          headers={[t.common.status, t.common.category, t.common.total]}
          rows={byStatus.map((row) => [
            text(row['code']),
            text(row['category']),
            text(row['count']),
          ])}
          empty={t.common.noRecords}
        />
      </HrPanel>
      <p className="text-sm text-slate-600">{t.messages.confidentiality}</p>
      <p className="text-sm text-slate-600">
        {locale === 'ar'
          ? 'هذه الوحدة لا تنفذ الرواتب أو المحاسبة.'
          : 'This module does not implement payroll or accounting.'}
      </p>
    </div>
  );
}

export function SettingsPanel({ locale, t, options, csrfToken }: HrPanelProps) {
  const [branchId, setBranchId] = useState(options.branches[0]?.id ?? '');
  const { data } = useHrFetch<Row>(
    branchId ? `/api/v1/admin/hr/settings?branchId=${branchId}` : null,
  );
  const setting = records(data?.['settings'])[0];
  const branchOptions = optionList(options.branches, locale);
  const scheduleOptions = optionList(
    options.workSchedules.filter((schedule) => schedule.branchId === branchId),
    locale,
  );
  return (
    <div className="space-y-4">
      <HrPanel title={t.settings.title} subtitle={t.settings.subtitle}>
        <label className="block max-w-sm space-y-1 text-sm">
          <span className="font-medium text-slate-700">{t.common.branch}</span>
          <select
            value={branchId}
            onChange={(event) => setBranchId(event.target.value)}
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          >
            {branchOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        {branchId ? (
          <HrActionForm
            key={setting ? text(setting['id']) : `new-${branchId}`}
            endpoint="/api/v1/admin/hr/settings"
            csrfToken={csrfToken}
            submitLabel={t.common.save}
            successMessage={t.messages.saved}
            hidden={{ branchId }}
            fields={[
              {
                name: 'isEnabled',
                label: t.settings.enabled,
                type: 'checkbox',
                defaultValue: setting ? Boolean(setting['isEnabled']) : true,
              },
              {
                name: 'employeeNumberPrefix',
                label: t.settings.prefix,
                required: true,
                defaultValue: text(setting?.['employeeNumberPrefix'] ?? 'EMP'),
              },
              {
                name: 'employeeNumberPadding',
                label: t.settings.padding,
                type: 'number',
                required: true,
                defaultValue: Number(setting?.['employeeNumberPadding'] ?? 4),
              },
              {
                name: 'contractExpiryAlertDays',
                label: t.settings.alertDays,
                type: 'number',
                required: true,
                defaultValue: Number(setting?.['contractExpiryAlertDays'] ?? 30),
              },
              {
                name: 'probationDefaultDays',
                label: t.settings.probationDays,
                type: 'number',
                required: true,
                defaultValue: Number(setting?.['probationDefaultDays'] ?? 90),
              },
              {
                name: 'defaultWorkScheduleId',
                label: t.settings.defaultSchedule,
                type: 'select',
                options: scheduleOptions,
                emptyAsNull: true,
                defaultValue: text(setting?.['defaultWorkScheduleId'] ?? ''),
              },
              {
                name: 'allowEmployeeSelfService',
                label: t.settings.selfService,
                type: 'checkbox',
                defaultValue: setting ? Boolean(setting['allowEmployeeSelfService']) : true,
              },
              {
                name: 'requireLeaveApproval',
                label: t.settings.leaveApproval,
                type: 'checkbox',
                defaultValue: setting ? Boolean(setting['requireLeaveApproval']) : true,
              },
              {
                name: 'allowPartialDayLeave',
                label: t.settings.partialLeave,
                type: 'checkbox',
                defaultValue: setting ? Boolean(setting['allowPartialDayLeave']) : true,
              },
              {
                name: 'attendanceRequiresApproval',
                label: t.settings.attendanceApproval,
                type: 'checkbox',
                defaultValue: setting ? Boolean(setting['attendanceRequiresApproval']) : true,
              },
              {
                name: 'notes',
                label: t.common.notes,
                type: 'textarea',
                emptyAsNull: true,
                defaultValue: text(setting?.['notes'] ?? ''),
              },
            ]}
          />
        ) : null}
      </HrPanel>
      <HrPanel title={t.settings.bootstrap} subtitle={t.settings.bootstrapHint}>
        <HrActionForm
          endpoint="/api/v1/admin/hr/settings/bootstrap"
          csrfToken={csrfToken}
          submitLabel={t.settings.bootstrap}
          successMessage={t.settings.bootstrapDone}
          hidden={{ branchId }}
          fields={[]}
        />
      </HrPanel>
    </div>
  );
}

export function EmployeesPanel({ locale, t, options, permissions }: HrPanelProps) {
  const [branchId, setBranchId] = useState(options.branches[0]?.id ?? '');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const params = new URLSearchParams();
  if (branchId) params.set('branchId', branchId);
  if (search) params.set('search', search);
  params.set('page', String(page));
  params.set('pageSize', '25');
  const { data, loading, error } = useHrFetch<Row>(
    `/api/v1/admin/hr/employees?${params.toString()}`,
  );
  const rows = records(data?.['employees']);
  const total = Number(data?.['total'] ?? 0);
  const branchOptions = optionList(options.branches, locale);
  return (
    <div className="space-y-4">
      <HrPanel
        title={t.employees.title}
        subtitle={t.employees.subtitle}
        actions={
          permissions.employeeCreate ? (
            <Link
              href={`/${locale}/admin/hr/employees/new`}
              className="rounded-md bg-slate-900 px-3 py-2 text-sm font-semibold text-white"
            >
              {t.employees.newEmployee}
            </Link>
          ) : null
        }
      >
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs font-medium text-slate-600">
            {t.common.branch}
            <select
              value={branchId}
              onChange={(event) => {
                setBranchId(event.target.value);
                setPage(1);
              }}
              className="mt-1 block rounded-md border border-slate-300 px-3 py-2 text-sm"
            >
              {branchOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium text-slate-600">
            {t.common.search}
            <input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              className="mt-1 block rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <span className="text-xs text-slate-500">
            {t.common.total}: {total}
          </span>
        </div>
        {loading ? <p className="text-sm text-slate-500">{t.common.loading}</p> : null}
        {error ? <p className="text-sm text-rose-700">{error}</p> : null}
        <HrTable
          headers={[
            t.employees.employeeNumber,
            t.common.nameEn,
            t.common.branch,
            t.common.department,
            t.common.jobTitle,
            t.common.employmentStatus,
            t.common.actions,
          ]}
          rows={rows.map((row) => [
            text(row['employeeNumber']),
            labelName({ nameEn: text(row['nameEn']), nameAr: text(row['nameAr']) }, locale),
            branchName(child(row, 'branch'), locale),
            child(row, 'department')['nameEn'] ? branchName(child(row, 'department'), locale) : '—',
            child(row, 'jobTitle')['nameEn'] ? branchName(child(row, 'jobTitle'), locale) : '—',
            child(row, 'employmentStatus')['nameEn']
              ? branchName(child(row, 'employmentStatus'), locale)
              : '—',
            <Link
              key={text(row['id'])}
              href={`/${locale}/admin/hr/employees/${text(row['id'])}`}
              className="text-brand underline"
            >
              {t.common.view}
            </Link>,
          ])}
          empty={t.messages.noEmployees}
        />
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((value) => Math.max(1, value - 1))}
            className="rounded-md border border-slate-300 px-3 py-1 text-sm disabled:opacity-40"
          >
            {t.common.previous}
          </button>
          <span className="text-sm text-slate-600">
            {t.common.page} {page}
          </span>
          <button
            type="button"
            disabled={page * 25 >= total}
            onClick={() => setPage((value) => value + 1)}
            className="rounded-md border border-slate-300 px-3 py-1 text-sm disabled:opacity-40"
          >
            {t.common.next}
          </button>
        </div>
      </HrPanel>
      <p className="text-sm text-slate-600">{t.messages.confidentiality}</p>
    </div>
  );
}

export function EmployeeCreatePanel({ locale, t, options, csrfToken }: HrPanelProps) {
  const branchOptions = optionList(options.branches, locale);
  const employeeRows = options.employees as unknown as Row[];
  return (
    <HrPanel title={t.employees.createTitle} subtitle={t.employees.subtitle}>
      <HrActionForm
        endpoint="/api/v1/admin/hr/employees"
        csrfToken={csrfToken}
        submitLabel={t.common.create}
        successMessage={t.messages.created}
        columns={3}
        fields={[
          {
            name: 'branchId',
            label: t.common.branch,
            type: 'select',
            required: true,
            options: branchOptions,
          },
          { name: 'employeeNumber', label: t.employees.employeeNumber, emptyAsNull: true },
          {
            name: 'userId',
            label: t.employees.userId,
            type: 'select',
            options: options.users.map((user) => ({
              value: user.id,
              label: `${user.nameEn} — ${user.email}`,
            })),
            emptyAsNull: true,
          },
          { name: 'nameEn', label: t.common.nameEn, required: true },
          { name: 'nameAr', label: t.common.nameAr, required: true },
          { name: 'dateOfBirth', label: t.employees.dateOfBirth, type: 'date', emptyAsNull: true },
          { name: 'gender', label: t.employees.gender, emptyAsNull: true },
          {
            name: 'personalEmail',
            label: t.employees.personalEmail,
            type: 'email',
            emptyAsNull: true,
          },
          { name: 'workEmail', label: t.employees.workEmail, type: 'email', emptyAsNull: true },
          { name: 'phone', label: t.common.phone, emptyAsNull: true },
          { name: 'addressEn', label: `${t.common.address} (EN)`, emptyAsNull: true },
          { name: 'addressAr', label: `${t.common.address} (AR)`, emptyAsNull: true },
          { name: 'emergencyContactName', label: t.employees.emergencyContact, emptyAsNull: true },
          { name: 'emergencyContactPhone', label: t.employees.emergencyPhone, emptyAsNull: true },
          {
            name: 'emergencyContactRelation',
            label: t.employees.emergencyRelation,
            emptyAsNull: true,
          },
          {
            name: 'departmentId',
            label: t.common.department,
            type: 'select',
            options: optionList(
              options.departments.filter((row) => row.branchId === options.branches[0]?.id),
              locale,
            ),
            emptyAsNull: true,
          },
          {
            name: 'jobTitleId',
            label: t.common.jobTitle,
            type: 'select',
            options: optionList(options.jobTitles, locale),
            emptyAsNull: true,
          },
          {
            name: 'jobGradeId',
            label: t.common.jobGrade,
            type: 'select',
            options: optionList(options.jobGrades, locale),
            emptyAsNull: true,
          },
          {
            name: 'employmentTypeId',
            label: t.common.employmentType,
            type: 'select',
            options: optionList(options.employmentTypes, locale),
            emptyAsNull: true,
          },
          {
            name: 'employmentStatusId',
            label: t.common.employmentStatus,
            type: 'select',
            required: true,
            options: optionList(options.employmentStatuses, locale),
          },
          { name: 'hireDate', label: t.common.hireDate, type: 'date', required: true },
          {
            name: 'probationEndDate',
            label: t.employees.probationEnd,
            type: 'date',
            emptyAsNull: true,
          },
          {
            name: 'workScheduleId',
            label: t.employees.workSchedule,
            type: 'select',
            options: optionList(options.workSchedules, locale),
            emptyAsNull: true,
          },
          {
            name: 'reportingManagerId',
            label: t.common.manager,
            type: 'select',
            options: employeeOptions(employeeRows, locale),
            emptyAsNull: true,
          },
          { name: 'workLocation', label: t.employees.workLocation, emptyAsNull: true },
          {
            name: 'yearsExperience',
            label: t.employees.yearsExperience,
            type: 'number',
            emptyAsNull: true,
          },
          {
            name: 'teachingSpecializations',
            label: t.employees.teachingSpecializations,
            emptyAsNull: true,
          },
          {
            name: 'qualificationsSummary',
            label: t.employees.qualificationsSummary,
            type: 'textarea',
            emptyAsNull: true,
          },
          {
            name: 'certificationsSummary',
            label: t.employees.certificationsSummary,
            type: 'textarea',
            emptyAsNull: true,
          },
          {
            name: 'previousEmployment',
            label: t.employees.previousEmployment,
            type: 'textarea',
            emptyAsNull: true,
          },
          { name: 'skills', label: t.employees.skills, type: 'textarea', emptyAsNull: true },
          { name: 'isActive', label: t.common.active, type: 'checkbox', defaultValue: true },
        ]}
      />
    </HrPanel>
  );
}

export function EmployeeDetailPanel({
  locale,
  t,
  options,
  csrfToken,
  permissions,
  employeeId,
}: HrPanelProps & { employeeId: string }) {
  const { data, loading, error } = useHrFetch<Row>(`/api/v1/admin/hr/employees/${employeeId}`);
  const employee = record(data?.['employee']);
  const statusOptions = optionList(options.employmentStatuses, locale);
  const departmentOptions = optionList(
    options.departments.filter((row) => row.branchId === text(employee['branchId'])),
    locale,
  );
  const employeeRows = options.employees as unknown as Row[];
  const categoryOptions = options.documentCategories.map((category) => ({
    id: category.id,
    label: labelName(category, locale),
    isConfidential: category.isConfidential,
  }));
  if (loading) return <p className="text-sm text-slate-500">{t.common.loading}</p>;
  if (error) return <p className="text-sm text-rose-700">{error}</p>;
  if (!employee['id']) return <p className="text-sm text-slate-500">{t.employees.noDetail}</p>;
  return (
    <div className="space-y-4">
      <HrPanel
        title={`${text(employee['employeeNumber'])} — ${labelName(
          { nameEn: text(employee['nameEn']), nameAr: text(employee['nameAr']) },
          locale,
        )}`}
        subtitle={t.employees.editTitle}
      >
        <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <Info label={t.common.branch} value={branchName(child(employee, 'branch'), locale)} />
          <Info
            label={t.common.department}
            value={
              child(employee, 'department')['nameEn']
                ? branchName(child(employee, 'department'), locale)
                : '—'
            }
          />
          <Info
            label={t.common.jobTitle}
            value={
              child(employee, 'jobTitle')['nameEn']
                ? branchName(child(employee, 'jobTitle'), locale)
                : '—'
            }
          />
          <Info
            label={t.common.jobGrade}
            value={
              child(employee, 'jobGrade')['nameEn']
                ? branchName(child(employee, 'jobGrade'), locale)
                : '—'
            }
          />
          <Info
            label={t.common.employmentType}
            value={
              child(employee, 'employmentType')['nameEn']
                ? branchName(child(employee, 'employmentType'), locale)
                : '—'
            }
          />
          <Info
            label={t.common.employmentStatus}
            value={
              child(employee, 'employmentStatus')['nameEn']
                ? branchName(child(employee, 'employmentStatus'), locale)
                : '—'
            }
          />
          <Info label={t.common.hireDate} value={isoDate(text(employee['hireDate']))} />
          <Info label={t.employees.workEmail} value={text(employee['workEmail']) || '—'} />
          <Info label={t.common.phone} value={text(employee['phone']) || '—'} />
          <Info label={t.employees.workLocation} value={text(employee['workLocation']) || '—'} />
          <Info
            label={t.common.manager}
            value={
              child(employee, 'reportingManager')['nameEn']
                ? branchName(child(employee, 'reportingManager'), locale)
                : '—'
            }
          />
          <Info
            label={t.employees.workSchedule}
            value={
              child(employee, 'workSchedule')['nameEn']
                ? branchName(child(employee, 'workSchedule'), locale)
                : '—'
            }
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={`/api/v1/admin/hr/employees/${employeeId}`}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-sm"
          >
            {t.common.details}
          </a>
          {text(employee['userId']) ? (
            <span className="rounded-md bg-slate-100 px-3 py-1.5 text-sm text-slate-600">
              {t.employees.userId}: {text(child(employee, 'user')['email'])}
            </span>
          ) : null}
        </div>
      </HrPanel>

      {permissions.employeeUpdate ? (
        <HrPanel title={t.employees.changeStatus}>
          <HrActionForm
            endpoint={`/api/v1/admin/hr/employees/${employeeId}/status`}
            csrfToken={csrfToken}
            submitLabel={t.common.save}
            successMessage={t.messages.saved}
            fields={[
              {
                name: 'employmentStatusId',
                label: t.common.employmentStatus,
                type: 'select',
                required: true,
                options: statusOptions,
                defaultValue: text(employee['employmentStatusId']),
              },
              {
                name: 'effectiveDate',
                label: t.employees.effectiveDate,
                type: 'date',
                required: true,
              },
              { name: 'reason', label: t.common.reason, required: true, help: t.common.reasonHint },
            ]}
          />
        </HrPanel>
      ) : null}

      {permissions.assignmentManage ? (
        <HrPanel title={t.employees.addAssignment} subtitle={t.assignments.subtitle}>
          <HrActionForm
            endpoint={`/api/v1/admin/hr/employees/${employeeId}/assignments`}
            csrfToken={csrfToken}
            submitLabel={t.common.save}
            successMessage={t.messages.saved}
            columns={3}
            fields={[
              {
                name: 'branchId',
                label: t.common.branch,
                type: 'select',
                options: optionList(options.branches, locale),
                defaultValue: text(employee['branchId']),
              },
              {
                name: 'departmentId',
                label: t.common.department,
                type: 'select',
                options: departmentOptions,
                emptyAsNull: true,
              },
              {
                name: 'jobTitleId',
                label: t.common.jobTitle,
                type: 'select',
                options: optionList(options.jobTitles, locale),
                emptyAsNull: true,
              },
              {
                name: 'jobGradeId',
                label: t.common.jobGrade,
                type: 'select',
                options: optionList(options.jobGrades, locale),
                emptyAsNull: true,
              },
              {
                name: 'reportingManagerId',
                label: t.common.manager,
                type: 'select',
                options: employeeOptions(
                  employeeRows.filter((row) => text(row['id']) !== employeeId),
                  locale,
                ),
                emptyAsNull: true,
              },
              { name: 'workLocation', label: t.employees.workLocation, emptyAsNull: true },
              {
                name: 'assignmentType',
                label: t.employees.assignmentType,
                type: 'select',
                required: true,
                options: [
                  'HIRE',
                  'PROMOTION',
                  'TRANSFER',
                  'DEPARTMENT_CHANGE',
                  'JOB_TITLE_CHANGE',
                  'ADDITIONAL_RESPONSIBILITY',
                  'OTHER',
                ].map((value) => ({ value, label: value })),
              },
              {
                name: 'isPrimary',
                label: t.employees.isPrimary,
                type: 'checkbox',
                defaultValue: true,
              },
              {
                name: 'effectiveFrom',
                label: t.employees.effectiveFrom,
                type: 'date',
                required: true,
              },
              {
                name: 'effectiveTo',
                label: t.employees.effectiveTo,
                type: 'date',
                emptyAsNull: true,
              },
              { name: 'reason', label: t.assignments.assignmentReason, required: true },
            ]}
          />
        </HrPanel>
      ) : null}

      {permissions.employeeUpdate ? (
        <HrPanel title={t.employees.qualifications}>
          <HrTable
            headers={[
              t.employees.degree,
              t.employees.institution,
              t.employees.fieldOfStudy,
              t.employees.startYear,
              t.employees.endYear,
            ]}
            rows={childRecords(data ?? {}, 'qualifications').map((row) => [
              text(row['degree']),
              text(row['institution']),
              text(row['fieldOfStudy']) || '—',
              text(row['startYear']) || '—',
              text(row['endYear']) || '—',
            ])}
            empty={t.common.noRecords}
          />
          <HrActionForm
            endpoint={`/api/v1/admin/hr/employees/${employeeId}/qualifications`}
            csrfToken={csrfToken}
            submitLabel={t.employees.addQualification}
            successMessage={t.messages.saved}
            fields={[
              { name: 'degree', label: t.employees.degree, required: true },
              { name: 'institution', label: t.employees.institution, required: true },
              { name: 'fieldOfStudy', label: t.employees.fieldOfStudy, emptyAsNull: true },
              {
                name: 'startYear',
                label: t.employees.startYear,
                type: 'number',
                emptyAsNull: true,
              },
              { name: 'endYear', label: t.employees.endYear, type: 'number', emptyAsNull: true },
              { name: 'grade', label: t.common.score, emptyAsNull: true },
              { name: 'notes', label: t.common.notes, type: 'textarea', emptyAsNull: true },
            ]}
          />
        </HrPanel>
      ) : null}

      {permissions.employeeUpdate ? (
        <HrPanel title={t.employees.certifications}>
          <HrTable
            headers={[
              t.employees.certifications,
              t.employees.issuer,
              t.employees.issuedAt,
              t.employees.expiresAt,
            ]}
            rows={childRecords(data ?? {}, 'certifications').map((row) => [
              text(row['name']),
              text(row['issuer']),
              isoDate(text(row['issuedAt'])) || '—',
              isoDate(text(row['expiresAt'])) || '—',
            ])}
            empty={t.common.noRecords}
          />
          <HrActionForm
            endpoint={`/api/v1/admin/hr/employees/${employeeId}/certifications`}
            csrfToken={csrfToken}
            submitLabel={t.employees.addCertification}
            successMessage={t.messages.saved}
            fields={[
              { name: 'name', label: t.employees.certifications, required: true },
              { name: 'issuer', label: t.employees.issuer, required: true },
              { name: 'referenceNumber', label: t.common.reference, emptyAsNull: true },
              { name: 'issuedAt', label: t.employees.issuedAt, type: 'date', emptyAsNull: true },
              { name: 'expiresAt', label: t.employees.expiresAt, type: 'date', emptyAsNull: true },
              { name: 'notes', label: t.common.notes, type: 'textarea', emptyAsNull: true },
            ]}
          />
        </HrPanel>
      ) : null}

      {permissions.employeeUpdate ? (
        <HrPanel title={t.employees.skills}>
          <HrTable
            headers={[t.employees.skill, t.employees.proficiency]}
            rows={childRecords(data ?? {}, 'employeeSkills').map((row) => [
              text(row['skill']),
              text(row['proficiency']),
            ])}
            empty={t.common.noRecords}
          />
          <HrActionForm
            endpoint={`/api/v1/admin/hr/employees/${employeeId}/skills`}
            csrfToken={csrfToken}
            submitLabel={t.employees.addSkill}
            successMessage={t.messages.saved}
            fields={[
              { name: 'skill', label: t.employees.skill, required: true },
              {
                name: 'proficiency',
                label: t.employees.proficiency,
                type: 'select',
                required: true,
                options: ['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'EXPERT'].map((value) => ({
                  value,
                  label: value,
                })),
              },
              { name: 'notes', label: t.common.notes, type: 'textarea', emptyAsNull: true },
            ]}
          />
        </HrPanel>
      ) : null}

      {permissions.employeeUpdate ? (
        <HrPanel title={t.employees.notes}>
          <HrTable
            headers={[t.common.date, t.common.notes, t.common.confidential]}
            rows={childRecords(data ?? {}, 'notes').map((row) => [
              isoDateTime(text(row['createdAt'])),
              text(row['note']),
              row['isConfidential'] ? t.common.confidential : '—',
            ])}
            empty={t.common.noRecords}
          />
          <HrActionForm
            endpoint={`/api/v1/admin/hr/employees/${employeeId}/notes`}
            csrfToken={csrfToken}
            submitLabel={t.employees.addNote}
            successMessage={t.messages.saved}
            fields={[
              { name: 'note', label: t.common.notes, type: 'textarea', required: true },
              { name: 'isConfidential', label: t.employees.confidentialNote, type: 'checkbox' },
            ]}
          />
        </HrPanel>
      ) : null}

      {permissions.documentManage ? (
        <HrPanel title={t.employees.documents} subtitle={t.documents.subtitle}>
          <HrTable
            headers={[
              t.documents.titleField,
              t.documents.category,
              t.documents.expiresAt,
              t.common.confidential,
              t.common.actions,
            ]}
            rows={childRecords(data ?? {}, 'documents').map((row) => [
              text(row['title']),
              branchName(child(row, 'category'), locale),
              isoDate(text(row['expiresAt'])) || '—',
              row['isConfidential'] ? t.common.confidential : '—',
              <a
                key={text(row['id'])}
                href={`/api/v1/admin/hr/documents/${text(row['id'])}/download`}
                className="text-brand underline"
              >
                {t.common.download}
              </a>,
            ])}
            empty={t.common.noRecords}
          />
          <HrUploadForm
            csrfToken={csrfToken}
            branchId={text(employee['branchId'])}
            employeeId={employeeId}
            categories={categoryOptions}
            labels={t}
          />
        </HrPanel>
      ) : null}

      {permissions.teacherManage ? (
        <HrPanel title={t.employees.teacherData}>
          <HrTable
            headers={[t.common.subject, t.common.stage]}
            rows={[
              ...childRecords(data ?? {}, 'teacherSubjects').map((row) => [
                branchName(child(row, 'subject'), locale),
                '—',
              ]),
              ...childRecords(data ?? {}, 'teacherStages').map((row) => [
                '—',
                branchName(child(row, 'stage'), locale),
              ]),
            ]}
            empty={t.common.noRecords}
          />
          <div className="grid gap-3 lg:grid-cols-2">
            <HrActionForm
              endpoint={`/api/v1/admin/hr/employees/${employeeId}/teacher-subjects`}
              csrfToken={csrfToken}
              submitLabel={t.employees.addSubject}
              successMessage={t.messages.saved}
              fields={[
                {
                  name: 'subjectId',
                  label: t.common.subject,
                  type: 'select',
                  required: true,
                  options: optionList(options.subjects, locale),
                },
                { name: 'isPrimary', label: t.employees.isPrimary, type: 'checkbox' },
                { name: 'notes', label: t.common.notes, type: 'textarea', emptyAsNull: true },
              ]}
            />
            <HrActionForm
              endpoint={`/api/v1/admin/hr/employees/${employeeId}/teacher-stages`}
              csrfToken={csrfToken}
              submitLabel={t.employees.addStage}
              successMessage={t.messages.saved}
              fields={[
                {
                  name: 'stageId',
                  label: t.common.stage,
                  type: 'select',
                  required: true,
                  options: optionList(options.stages, locale),
                },
                { name: 'notes', label: t.common.notes, type: 'textarea', emptyAsNull: true },
              ]}
            />
            <HrActionForm
              endpoint={`/api/v1/admin/hr/employees/${employeeId}/teacher-assignments`}
              csrfToken={csrfToken}
              submitLabel={t.employees.addClassAssignment}
              successMessage={t.messages.saved}
              fields={[
                {
                  name: 'academicYearId',
                  label: t.common.academicYear,
                  type: 'select',
                  required: true,
                  options: optionList(options.academicYears, locale),
                },
                {
                  name: 'gradeId',
                  label: t.common.level,
                  type: 'select',
                  options: optionList(options.jobGrades, locale),
                  emptyAsNull: true,
                },
                {
                  name: 'sectionId',
                  label: t.common.section,
                  type: 'select',
                  options: optionList(options.sections, locale),
                  emptyAsNull: true,
                },
                {
                  name: 'classroomId',
                  label: t.common.classroom,
                  type: 'select',
                  options: optionList(options.classrooms, locale),
                  emptyAsNull: true,
                },
                {
                  name: 'subjectId',
                  label: t.common.subject,
                  type: 'select',
                  options: optionList(options.subjects, locale),
                  emptyAsNull: true,
                },
                {
                  name: 'role',
                  label: t.common.role,
                  type: 'select',
                  options: ['TEACHER', 'CO_TEACHER', 'SUPERVISOR'].map((value) => ({
                    value,
                    label: value,
                  })),
                },
                {
                  name: 'effectiveFrom',
                  label: t.employees.effectiveFrom,
                  type: 'date',
                  required: true,
                },
                {
                  name: 'effectiveTo',
                  label: t.employees.effectiveTo,
                  type: 'date',
                  emptyAsNull: true,
                },
              ]}
            />
          </div>
        </HrPanel>
      ) : null}
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
      <p className="font-medium text-slate-800">{value}</p>
    </div>
  );
}

export function DepartmentsPanel({ locale, t, options, csrfToken }: HrPanelProps) {
  const [branchId, setBranchId] = useState(options.branches[0]?.id ?? '');
  const { data, error } = useHrFetch<Row>(
    branchId ? `/api/v1/admin/hr/departments?branchId=${branchId}` : null,
  );
  const rows = records(data?.['items']);
  return (
    <div className="space-y-4">
      <HrPanel title={t.departments.title} subtitle={t.departments.subtitle}>
        <label className="block max-w-sm space-y-1 text-sm">
          <span className="font-medium text-slate-700">{t.common.branch}</span>
          <select
            value={branchId}
            onChange={(event) => setBranchId(event.target.value)}
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          >
            {optionList(options.branches, locale).map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        {error ? <p className="text-sm text-rose-700">{error}</p> : null}
        <HrTable
          headers={[
            t.common.code,
            t.common.nameEn,
            t.common.nameAr,
            t.departments.unitType,
            t.departments.parent,
            t.common.status,
          ]}
          rows={rows.map((row) => [
            text(row['code']),
            text(row['nameEn']),
            text(row['nameAr']),
            text(row['unitType']),
            child(row, 'parent')['nameEn'] ? branchName(child(row, 'parent'), locale) : '—',
            row['isActive'] ? t.common.active : t.common.inactive,
          ])}
          empty={t.common.noRecords}
        />
        <HrActionForm
          endpoint="/api/v1/admin/hr/departments"
          csrfToken={csrfToken}
          submitLabel={t.common.create}
          successMessage={t.messages.created}
          hidden={{ branchId }}
          fields={[
            { name: 'code', label: t.common.code, required: true, help: t.common.codeHint },
            { name: 'nameEn', label: t.common.nameEn, required: true },
            { name: 'nameAr', label: t.common.nameAr, required: true },
            {
              name: 'unitType',
              label: t.departments.unitType,
              type: 'select',
              options: ['DEPARTMENT', 'SECTION', 'UNIT'].map((value) => ({ value, label: value })),
            },
            {
              name: 'parentId',
              label: t.departments.parent,
              type: 'select',
              options: rows.map((row) => ({ value: text(row['id']), label: text(row['nameEn']) })),
              emptyAsNull: true,
            },
            {
              name: 'managerEmployeeId',
              label: t.departments.managerEmployee,
              type: 'select',
              options: employeeOptions(options.employees as unknown as Row[], locale),
              emptyAsNull: true,
            },
            { name: 'sortOrder', label: t.departments.sortOrder, type: 'number' },
            { name: 'isActive', label: t.common.active, type: 'checkbox', defaultValue: true },
          ]}
        />
      </HrPanel>
    </div>
  );
}

export function JobTitlesPanel({ locale, t, csrfToken }: HrPanelProps) {
  const grades = useHrFetch<Row>('/api/v1/admin/hr/job-grades');
  const titles = useHrFetch<Row>('/api/v1/admin/hr/job-titles');
  const gradeRows = records(grades.data?.['items']);
  const titleRows = records(titles.data?.['items']);
  return (
    <div className="space-y-4">
      <HrPanel title={t.jobTitles.title} subtitle={t.jobTitles.subtitle}>
        <HrTable
          headers={[t.common.code, t.common.nameEn, t.common.nameAr, t.jobTitles.gradeLevel]}
          rows={gradeRows.map((row) => [
            text(row['code']),
            text(row['nameEn']),
            text(row['nameAr']),
            text(row['level']),
          ])}
          empty={t.common.noRecords}
        />
        <HrActionForm
          endpoint="/api/v1/admin/hr/job-grades"
          csrfToken={csrfToken}
          submitLabel={t.common.create}
          successMessage={t.messages.created}
          fields={[
            { name: 'code', label: t.common.code, required: true, help: t.common.codeHint },
            { name: 'nameEn', label: t.common.nameEn, required: true },
            { name: 'nameAr', label: t.common.nameAr, required: true },
            { name: 'level', label: t.jobTitles.gradeLevel, type: 'number', required: true },
            {
              name: 'description',
              label: t.jobTitles.description,
              type: 'textarea',
              emptyAsNull: true,
            },
          ]}
        />
      </HrPanel>
      <HrPanel title={t.common.jobTitle}>
        <HrTable
          headers={[
            t.common.code,
            t.common.nameEn,
            t.common.nameAr,
            t.common.jobGrade,
            t.common.status,
          ]}
          rows={titleRows.map((row) => [
            text(row['code']),
            text(row['nameEn']),
            text(row['nameAr']),
            child(row, 'jobGrade')['nameEn'] ? branchName(child(row, 'jobGrade'), locale) : '—',
            row['isActive'] ? t.common.active : t.common.inactive,
          ])}
          empty={t.common.noRecords}
        />
        <HrActionForm
          endpoint="/api/v1/admin/hr/job-titles"
          csrfToken={csrfToken}
          submitLabel={t.common.create}
          successMessage={t.messages.created}
          fields={[
            { name: 'code', label: t.common.code, required: true, help: t.common.codeHint },
            { name: 'nameEn', label: t.common.nameEn, required: true },
            { name: 'nameAr', label: t.common.nameAr, required: true },
            {
              name: 'jobGradeId',
              label: t.common.jobGrade,
              type: 'select',
              options: optionList(gradeRows, locale),
              emptyAsNull: true,
            },
            {
              name: 'description',
              label: t.jobTitles.description,
              type: 'textarea',
              emptyAsNull: true,
            },
          ]}
        />
      </HrPanel>
    </div>
  );
}

export function AssignmentsPanel({ locale, t, options, csrfToken }: HrPanelProps) {
  const [employeeId, setEmployeeId] = useState('');
  const { data } = useHrFetch<Row>(employeeId ? `/api/v1/admin/hr/employees/${employeeId}` : null);
  const assignments = childRecords(data ?? {}, 'assignments');
  return (
    <div className="space-y-4">
      <HrPanel title={t.assignments.title} subtitle={t.assignments.subtitle}>
        <label className="block max-w-md space-y-1 text-sm">
          <span className="font-medium text-slate-700">{t.assignments.employee}</span>
          <select
            value={employeeId}
            onChange={(event) => setEmployeeId(event.target.value)}
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">—</option>
            {employeeOptions(options.employees as unknown as Row[], locale).map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <HrTable
          headers={[
            t.employees.effectiveFrom,
            t.employees.effectiveTo,
            t.employees.assignmentType,
            t.common.branch,
            t.common.department,
            t.common.jobTitle,
            t.common.reason,
          ]}
          rows={assignments.map((row) => [
            isoDate(text(row['effectiveFrom'])),
            isoDate(text(row['effectiveTo'])) || '—',
            text(row['assignmentType']),
            branchName(child(row, 'branch'), locale),
            child(row, 'department')['nameEn'] ? branchName(child(row, 'department'), locale) : '—',
            child(row, 'jobTitle')['nameEn'] ? branchName(child(row, 'jobTitle'), locale) : '—',
            text(row['reason']),
          ])}
          empty={t.common.noRecords}
        />
        {employeeId ? (
          <HrActionForm
            endpoint={`/api/v1/admin/hr/employees/${employeeId}/assignments`}
            csrfToken={csrfToken}
            submitLabel={t.employees.addAssignment}
            successMessage={t.messages.saved}
            fields={[
              {
                name: 'branchId',
                label: t.common.branch,
                type: 'select',
                required: true,
                options: optionList(options.branches, locale),
              },
              {
                name: 'departmentId',
                label: t.common.department,
                type: 'select',
                options: optionList(options.departments, locale),
                emptyAsNull: true,
              },
              {
                name: 'jobTitleId',
                label: t.common.jobTitle,
                type: 'select',
                options: optionList(options.jobTitles, locale),
                emptyAsNull: true,
              },
              {
                name: 'jobGradeId',
                label: t.common.jobGrade,
                type: 'select',
                options: optionList(options.jobGrades, locale),
                emptyAsNull: true,
              },
              {
                name: 'reportingManagerId',
                label: t.common.manager,
                type: 'select',
                options: employeeOptions(options.employees as unknown as Row[], locale),
                emptyAsNull: true,
              },
              { name: 'workLocation', label: t.employees.workLocation, emptyAsNull: true },
              {
                name: 'assignmentType',
                label: t.employees.assignmentType,
                type: 'select',
                required: true,
                options: [
                  'PROMOTION',
                  'TRANSFER',
                  'DEPARTMENT_CHANGE',
                  'JOB_TITLE_CHANGE',
                  'ADDITIONAL_RESPONSIBILITY',
                  'OTHER',
                ].map((value) => ({ value, label: value })),
              },
              {
                name: 'isPrimary',
                label: t.employees.isPrimary,
                type: 'checkbox',
                defaultValue: true,
              },
              {
                name: 'effectiveFrom',
                label: t.employees.effectiveFrom,
                type: 'date',
                required: true,
              },
              {
                name: 'effectiveTo',
                label: t.employees.effectiveTo,
                type: 'date',
                emptyAsNull: true,
              },
              { name: 'reason', label: t.assignments.assignmentReason, required: true },
            ]}
          />
        ) : (
          <p className="text-sm text-slate-500">{t.messages.noSelection}</p>
        )}
      </HrPanel>
    </div>
  );
}

export function ContractsPanel({ locale, t, options, csrfToken }: HrPanelProps) {
  const { data } = useHrFetch<Row>('/api/v1/admin/hr/contracts');
  const contracts = records(data?.['contracts']);
  const employeeRows = options.employees as unknown as Row[];
  return (
    <div className="space-y-4">
      <HrPanel title={t.contracts.title} subtitle={t.contracts.subtitle}>
        <HrTable
          headers={[
            t.contracts.contractNumber,
            t.common.employee,
            t.contracts.contractType,
            t.common.startDate,
            t.common.endDate,
            t.contracts.status,
          ]}
          rows={contracts.map((row) => [
            text(row['contractNumber']),
            employeeLabel(
              {
                employeeNumber: text(child(row, 'employee')['employeeNumber']),
                nameEn: text(child(row, 'employee')['nameEn']),
                nameAr: text(child(row, 'employee')['nameAr']),
              },
              locale,
            ),
            branchName(child(row, 'contractType'), locale),
            isoDate(text(row['startDate'])),
            isoDate(text(row['endDate'])) || '—',
            <StatusPill key={text(row['id'])} value={text(row['status'])} />,
          ])}
          empty={t.common.noRecords}
        />
        <HrActionForm
          endpoint="/api/v1/admin/hr/contracts"
          csrfToken={csrfToken}
          submitLabel={t.contracts.newContract}
          successMessage={t.messages.created}
          columns={3}
          fields={[
            {
              name: 'employeeId',
              label: t.common.employee,
              type: 'select',
              required: true,
              options: employeeOptions(employeeRows, locale),
            },
            { name: 'contractNumber', label: t.contracts.contractNumber, emptyAsNull: true },
            {
              name: 'contractTypeId',
              label: t.contracts.contractType,
              type: 'select',
              required: true,
              options: optionList(options.contractTypes, locale),
            },
            {
              name: 'jobTitleId',
              label: t.common.jobTitle,
              type: 'select',
              options: optionList(options.jobTitles, locale),
              emptyAsNull: true,
            },
            {
              name: 'departmentId',
              label: t.common.department,
              type: 'select',
              options: optionList(options.departments, locale),
              emptyAsNull: true,
            },
            { name: 'startDate', label: t.common.startDate, type: 'date', required: true },
            { name: 'endDate', label: t.common.endDate, type: 'date', emptyAsNull: true },
            {
              name: 'workingHoursPerWeek',
              label: t.contracts.workingHours,
              type: 'number',
              emptyAsNull: true,
            },
            {
              name: 'status',
              label: t.contracts.status,
              type: 'select',
              options: ['DRAFT', 'UNDER_REVIEW', 'APPROVED', 'ACTIVE'].map((value) => ({
                value,
                label: value,
              })),
              defaultValue: 'DRAFT',
            },
            { name: 'notes', label: t.common.notes, type: 'textarea', emptyAsNull: true },
          ]}
        />
      </HrPanel>
      <HrPanel title={t.contracts.status}>
        <HrActionForm
          endpoint="/api/v1/admin/hr/contracts/0/status"
          csrfToken={csrfToken}
          submitLabel={t.common.save}
          successMessage={t.messages.saved}
          fields={[
            {
              name: 'contractId',
              label: t.contracts.contractNumber,
              type: 'select',
              required: true,
              options: contracts.map((row) => ({
                value: text(row['id']),
                label: `${text(row['contractNumber'])} — ${text(row['status'])}`,
              })),
            },
            {
              name: 'status',
              label: t.contracts.status,
              type: 'select',
              required: true,
              options: [
                'DRAFT',
                'UNDER_REVIEW',
                'APPROVED',
                'ACTIVE',
                'EXPIRED',
                'RENEWED',
                'TERMINATED',
                'CANCELLED',
              ].map((value) => ({ value, label: value })),
            },
            { name: 'reason', label: t.common.reason, required: true },
          ]}
        />
      </HrPanel>
      <HrPanel title={t.contracts.renew}>
        <HrActionForm
          endpoint="/api/v1/admin/hr/contracts/0/renew"
          csrfToken={csrfToken}
          submitLabel={t.contracts.renew}
          successMessage={t.messages.saved}
          fields={[
            {
              name: 'contractId',
              label: t.contracts.contractNumber,
              type: 'select',
              required: true,
              options: contracts.map((row) => ({
                value: text(row['id']),
                label: text(row['contractNumber']),
              })),
            },
            { name: 'startDate', label: t.common.startDate, type: 'date', required: true },
            { name: 'endDate', label: t.common.endDate, type: 'date', emptyAsNull: true },
            {
              name: 'workingHoursPerWeek',
              label: t.contracts.workingHours,
              type: 'number',
              emptyAsNull: true,
            },
            { name: 'notes', label: t.common.notes, type: 'textarea', emptyAsNull: true },
          ]}
        />
      </HrPanel>
    </div>
  );
}

export function AttendancePanel({ locale, t, options, csrfToken }: HrPanelProps) {
  const { data } = useHrFetch<Row>('/api/v1/admin/hr/attendance');
  const recordsList = records(data?.['records']);
  const employeeRows = options.employees as unknown as Row[];
  return (
    <div className="space-y-4">
      <HrPanel title={t.attendance.title} subtitle={t.attendance.subtitle}>
        <HrTable
          headers={[
            t.common.date,
            t.common.employee,
            t.attendance.checkIn,
            t.attendance.checkOut,
            t.common.status,
            t.attendance.lateMinutes,
            t.attendance.earlyMinutes,
            t.attendance.overtimeMinutes,
          ]}
          rows={recordsList.map((row) => [
            isoDate(text(row['attendanceDate'])),
            employeeLabel(
              {
                employeeNumber: text(child(row, 'employee')['employeeNumber']),
                nameEn: text(child(row, 'employee')['nameEn']),
                nameAr: text(child(row, 'employee')['nameAr']),
              },
              locale,
            ),
            isoDateTime(text(row['checkInAt'])) || '—',
            isoDateTime(text(row['checkOutAt'])) || '—',
            <StatusPill key={text(row['id'])} value={text(row['status'])} />,
            text(row['lateMinutes']),
            text(row['earlyDepartureMinutes']),
            text(row['overtimeMinutes']),
          ])}
          empty={t.common.noRecords}
        />
        <HrActionForm
          endpoint="/api/v1/admin/hr/attendance"
          csrfToken={csrfToken}
          submitLabel={t.attendance.record}
          successMessage={t.messages.saved}
          columns={3}
          fields={[
            {
              name: 'employeeId',
              label: t.common.employee,
              type: 'select',
              required: true,
              options: employeeOptions(employeeRows, locale),
            },
            { name: 'attendanceDate', label: t.common.date, type: 'date', required: true },
            {
              name: 'workScheduleId',
              label: t.attendance.schedule,
              type: 'select',
              options: optionList(options.workSchedules, locale),
              emptyAsNull: true,
            },
            {
              name: 'checkInAt',
              label: t.attendance.checkIn,
              type: 'datetime-local',
              emptyAsNull: true,
            },
            {
              name: 'checkOutAt',
              label: t.attendance.checkOut,
              type: 'datetime-local',
              emptyAsNull: true,
            },
            {
              name: 'status',
              label: t.common.status,
              type: 'select',
              options: [
                'PRESENT',
                'LATE',
                'EARLY_DEPARTURE',
                'ABSENT',
                'ON_LEAVE',
                'HOLIDAY',
                'REMOTE',
                'PARTIAL',
              ].map((value) => ({ value, label: value })),
              emptyAsNull: true,
            },
            {
              name: 'overtimeMinutes',
              label: t.attendance.overtimeMinutes,
              type: 'number',
              emptyAsNull: true,
            },
            {
              name: 'source',
              label: t.attendance.source,
              type: 'select',
              options: ['MANUAL', 'IMPORT', 'SYSTEM'].map((value) => ({ value, label: value })),
              defaultValue: 'MANUAL',
            },
            { name: 'notes', label: t.common.notes, type: 'textarea', emptyAsNull: true },
          ]}
        />
      </HrPanel>
      <HrPanel title={t.attendance.requestCorrection}>
        <HrActionForm
          endpoint="/api/v1/admin/hr/attendance/corrections"
          csrfToken={csrfToken}
          submitLabel={t.attendance.requestCorrection}
          successMessage={t.messages.saved}
          fields={[
            {
              name: 'attendanceId',
              label: t.common.date,
              type: 'select',
              required: true,
              options: recordsList.map((row) => ({
                value: text(row['id']),
                label: `${isoDate(text(row['attendanceDate']))} — ${text(child(row, 'employee')['nameEn'])}`,
              })),
            },
            {
              name: 'requestedCheckInAt',
              label: t.attendance.requestedCheckIn,
              type: 'datetime-local',
              emptyAsNull: true,
            },
            {
              name: 'requestedCheckOutAt',
              label: t.attendance.requestedCheckOut,
              type: 'datetime-local',
              emptyAsNull: true,
            },
            {
              name: 'requestedStatus',
              label: t.attendance.requestedStatus,
              type: 'select',
              options: [
                'PRESENT',
                'LATE',
                'EARLY_DEPARTURE',
                'ABSENT',
                'ON_LEAVE',
                'HOLIDAY',
                'REMOTE',
                'PARTIAL',
              ].map((value) => ({ value, label: value })),
              emptyAsNull: true,
            },
            { name: 'reason', label: t.attendance.correctionReason, required: true },
          ]}
        />
      </HrPanel>
    </div>
  );
}

export function CorrectionsPanel({ locale, t, csrfToken }: HrPanelProps) {
  const { data } = useHrFetch<Row>('/api/v1/admin/hr/attendance/corrections');
  const corrections = records(data?.['corrections']);
  return (
    <HrPanel title={t.attendance.correctionsTitle} subtitle={t.attendance.correctionsSubtitle}>
      <HrTable
        headers={[t.common.date, t.common.employee, t.common.reason, t.common.status]}
        rows={corrections.map((row) => [
          isoDate(text(child(row, 'attendance')['attendanceDate'])),
          employeeLabel(
            {
              employeeNumber: text(child(row, 'employee')['employeeNumber']),
              nameEn: text(child(row, 'employee')['nameEn']),
              nameAr: text(child(row, 'employee')['nameAr']),
            },
            locale,
          ),
          text(row['reason']),
          <StatusPill key={text(row['id'])} value={text(row['status'])} />,
        ])}
        empty={t.common.noRecords}
      />
      <HrActionForm
        endpoint="/api/v1/admin/hr/attendance/corrections/0"
        csrfToken={csrfToken}
        submitLabel={t.attendance.review}
        successMessage={t.messages.saved}
        fields={[
          {
            name: 'correctionId',
            label: t.attendance.correctionsTitle,
            type: 'select',
            required: true,
            options: corrections.map((row) => ({
              value: text(row['id']),
              label: `${text(child(row, 'employee')['nameEn'])} — ${text(row['status'])}`,
            })),
          },
          {
            name: 'decision',
            label: t.common.decision,
            type: 'select',
            required: true,
            options: ['APPROVED', 'REJECTED'].map((value) => ({ value, label: value })),
          },
          { name: 'reviewNotes', label: t.attendance.reviewNotes, required: true },
        ]}
      />
    </HrPanel>
  );
}

export function LeavesPanel({ locale, t, options, csrfToken }: HrPanelProps) {
  const balances = useHrFetch<Row>('/api/v1/admin/hr/leave-balances');
  const leaves = useHrFetch<Row>('/api/v1/admin/hr/leaves');
  const permissions = useHrFetch<Row>('/api/v1/admin/hr/permission-requests');
  const balanceRows = records(balances.data?.['balances']);
  const leaveRows = records(leaves.data?.['requests']);
  const permissionRows = records(permissions.data?.['permissionRequests']);
  const employeeRows = options.employees as unknown as Row[];
  return (
    <div className="space-y-4">
      <HrPanel title={t.leaves.balanceTitle} subtitle={t.leaves.balanceWarning}>
        <HrTable
          headers={[
            t.common.employee,
            t.common.leaveType,
            t.leaves.periodKey,
            t.leaves.entitledDays,
            t.leaves.usedDays,
            t.leaves.pendingDays,
            t.leaves.availableDays,
          ]}
          rows={balanceRows.map((row) => [
            employeeLabel(
              {
                employeeNumber: text(child(row, 'employee')['employeeNumber']),
                nameEn: text(child(row, 'employee')['nameEn']),
                nameAr: text(child(row, 'employee')['nameAr']),
              },
              locale,
            ),
            branchName(child(row, 'leaveType'), locale),
            text(row['periodKey']),
            text(row['entitledDays']),
            text(row['usedDays']),
            text(row['pendingDays']),
            String(
              Number(row['entitledDays'] ?? 0) +
                Number(row['accruedDays'] ?? 0) +
                Number(row['carriedOverDays'] ?? 0) +
                Number(row['adjustmentDays'] ?? 0) -
                Number(row['usedDays'] ?? 0) -
                Number(row['pendingDays'] ?? 0),
            ),
          ])}
          empty={t.common.noRecords}
        />
        <HrActionForm
          endpoint="/api/v1/admin/hr/leave-balances"
          csrfToken={csrfToken}
          submitLabel={t.leaves.setBalance}
          successMessage={t.messages.saved}
          fields={[
            {
              name: 'employeeId',
              label: t.common.employee,
              type: 'select',
              required: true,
              options: employeeOptions(employeeRows, locale),
            },
            {
              name: 'leaveTypeId',
              label: t.common.leaveType,
              type: 'select',
              required: true,
              options: optionList(options.leaveTypes, locale),
            },
            {
              name: 'periodKey',
              label: t.leaves.periodKey,
              required: true,
              defaultValue: String(new Date().getUTCFullYear()),
            },
            { name: 'entitledDays', label: t.leaves.entitledDays, type: 'number', required: true },
            { name: 'accruedDays', label: t.leaves.accruedDays, type: 'number' },
            { name: 'carriedOverDays', label: t.leaves.carriedOverDays, type: 'number' },
            { name: 'adjustmentDays', label: t.leaves.adjustmentDays, type: 'number' },
          ]}
        />
      </HrPanel>
      <HrPanel title={t.leaves.title} subtitle={t.leaves.subtitle}>
        <HrTable
          headers={[
            t.common.employee,
            t.common.leaveType,
            t.common.startDate,
            t.common.endDate,
            t.common.days,
            t.common.status,
          ]}
          rows={leaveRows.map((row) => [
            employeeLabel(
              {
                employeeNumber: text(child(row, 'employee')['employeeNumber']),
                nameEn: text(child(row, 'employee')['nameEn']),
                nameAr: text(child(row, 'employee')['nameAr']),
              },
              locale,
            ),
            branchName(child(row, 'leaveType'), locale),
            isoDate(text(row['startDate'])),
            isoDate(text(row['endDate'])),
            text(row['days']),
            <StatusPill key={text(row['id'])} value={text(row['status'])} />,
          ])}
          empty={t.common.noRecords}
        />
        <HrActionForm
          endpoint="/api/v1/admin/hr/leaves"
          csrfToken={csrfToken}
          submitLabel={t.leaves.requestLeave}
          successMessage={t.messages.created}
          fields={[
            {
              name: 'employeeId',
              label: t.common.employee,
              type: 'select',
              required: true,
              options: employeeOptions(employeeRows, locale),
            },
            {
              name: 'leaveTypeId',
              label: t.common.leaveType,
              type: 'select',
              required: true,
              options: optionList(options.leaveTypes, locale),
            },
            { name: 'startDate', label: t.common.startDate, type: 'date', required: true },
            { name: 'endDate', label: t.common.endDate, type: 'date', required: true },
            { name: 'days', label: t.common.days, type: 'number', required: true, defaultValue: 1 },
            { name: 'isPartialDay', label: t.leaves.partialDay, type: 'checkbox' },
            {
              name: 'startTime',
              label: `${t.common.time} (from)`,
              type: 'time',
              emptyAsNull: true,
            },
            { name: 'endTime', label: `${t.common.time} (to)`, type: 'time', emptyAsNull: true },
            { name: 'reason', label: t.common.reason, type: 'textarea', required: true },
            { name: 'submit', label: t.leaves.submitRequest, type: 'checkbox', defaultValue: true },
          ]}
        />
        <HrActionForm
          endpoint="/api/v1/admin/hr/leaves/0"
          csrfToken={csrfToken}
          submitLabel={t.leaves.transition}
          successMessage={t.messages.saved}
          fields={[
            {
              name: 'leaveRequestId',
              label: t.leaves.title,
              type: 'select',
              required: true,
              options: leaveRows.map((row) => ({
                value: text(row['id']),
                label: `${text(child(row, 'employee')['nameEn'])} — ${text(row['status'])}`,
              })),
            },
            {
              name: 'status',
              label: t.common.status,
              type: 'select',
              required: true,
              options: [
                'SUBMITTED',
                'UNDER_REVIEW',
                'APPROVED',
                'REJECTED',
                'CANCELLED',
                'COMPLETED',
              ].map((value) => ({ value, label: value })),
            },
            { name: 'reason', label: t.common.reason, emptyAsNull: true },
            {
              name: 'returnToWorkDate',
              label: t.leaves.returnToWork,
              type: 'date',
              emptyAsNull: true,
            },
          ]}
        />
      </HrPanel>
      <HrPanel title={t.leaves.permissionRequests}>
        <HrTable
          headers={[
            t.common.date,
            t.common.employee,
            t.leaves.permissionType,
            t.leaves.minutes,
            t.common.status,
          ]}
          rows={permissionRows.map((row) => [
            isoDate(text(row['requestDate'])),
            employeeLabel(
              {
                employeeNumber: text(child(row, 'employee')['employeeNumber']),
                nameEn: text(child(row, 'employee')['nameEn']),
                nameAr: text(child(row, 'employee')['nameAr']),
              },
              locale,
            ),
            text(row['requestType']),
            text(row['minutes']),
            <StatusPill key={text(row['id'])} value={text(row['status'])} />,
          ])}
          empty={t.common.noRecords}
        />
        <HrActionForm
          endpoint="/api/v1/admin/hr/permission-requests"
          csrfToken={csrfToken}
          submitLabel={t.leaves.permissionRequest}
          successMessage={t.messages.created}
          fields={[
            {
              name: 'employeeId',
              label: t.common.employee,
              type: 'select',
              required: true,
              options: employeeOptions(employeeRows, locale),
            },
            {
              name: 'requestType',
              label: t.leaves.permissionType,
              type: 'select',
              required: true,
              options: ['LATE_ARRIVAL', 'EARLY_DEPARTURE', 'SHORT_ABSENCE'].map((value) => ({
                value,
                label: value,
              })),
            },
            { name: 'requestDate', label: t.common.date, type: 'date', required: true },
            { name: 'startTime', label: `${t.common.time} (from)`, type: 'time', required: true },
            { name: 'endTime', label: `${t.common.time} (to)`, type: 'time', required: true },
            { name: 'minutes', label: t.leaves.minutes, type: 'number', required: true },
            { name: 'reason', label: t.common.reason, type: 'textarea', required: true },
          ]}
        />
        <HrActionForm
          endpoint="/api/v1/admin/hr/permission-requests/0"
          csrfToken={csrfToken}
          submitLabel={t.leaves.reviewPermission}
          successMessage={t.messages.saved}
          fields={[
            {
              name: 'permissionRequestId',
              label: t.leaves.permissionRequests,
              type: 'select',
              required: true,
              options: permissionRows.map((row) => ({
                value: text(row['id']),
                label: `${text(child(row, 'employee')['nameEn'])} — ${text(row['status'])}`,
              })),
            },
            {
              name: 'status',
              label: t.common.status,
              type: 'select',
              required: true,
              options: ['APPROVED', 'REJECTED', 'CANCELLED'].map((value) => ({
                value,
                label: value,
              })),
            },
            { name: 'reason', label: t.common.reason, required: true },
          ]}
        />
      </HrPanel>
    </div>
  );
}

export function RequestsPanel({ locale, t, options, csrfToken }: HrPanelProps) {
  const requests = useHrFetch<Row>('/api/v1/admin/hr/requests');
  const letters = useHrFetch<Row>('/api/v1/admin/hr/letters');
  const requestRows = records(requests.data?.['requests']);
  const letterRows = records(letters.data?.['letters']);
  const employeeRows = options.employees as unknown as Row[];
  return (
    <div className="space-y-4">
      <HrPanel title={t.requests.requests} subtitle={t.requests.subtitle}>
        <HrTable
          headers={[
            t.common.reference,
            t.common.employee,
            t.requests.requestType,
            t.requests.subject,
            t.common.status,
          ]}
          rows={requestRows.map((row) => [
            text(row['referenceNumber']),
            employeeLabel(
              {
                employeeNumber: text(child(row, 'employee')['employeeNumber']),
                nameEn: text(child(row, 'employee')['nameEn']),
                nameAr: text(child(row, 'employee')['nameAr']),
              },
              locale,
            ),
            branchName(child(row, 'requestType'), locale),
            text(row['subject']),
            <StatusPill key={text(row['id'])} value={text(row['status'])} />,
          ])}
          empty={t.common.noRecords}
        />
        <HrActionForm
          endpoint="/api/v1/admin/hr/requests"
          csrfToken={csrfToken}
          submitLabel={t.requests.createRequest}
          successMessage={t.messages.created}
          fields={[
            {
              name: 'employeeId',
              label: t.common.employee,
              type: 'select',
              required: true,
              options: employeeOptions(employeeRows, locale),
            },
            {
              name: 'requestTypeId',
              label: t.requests.requestType,
              type: 'select',
              required: true,
              options: optionList(options.requestTypes, locale),
            },
            { name: 'subject', label: t.requests.subject, required: true },
            { name: 'details', label: t.requests.details, type: 'textarea', emptyAsNull: true },
            { name: 'submit', label: t.common.submit, type: 'checkbox', defaultValue: true },
          ]}
        />
        <HrActionForm
          endpoint="/api/v1/admin/hr/requests/0/status"
          csrfToken={csrfToken}
          submitLabel={t.requests.transition}
          successMessage={t.messages.saved}
          fields={[
            {
              name: 'requestId',
              label: t.requests.requests,
              type: 'select',
              required: true,
              options: requestRows.map((row) => ({
                value: text(row['id']),
                label: `${text(row['referenceNumber'])} — ${text(row['status'])}`,
              })),
            },
            {
              name: 'status',
              label: t.common.status,
              type: 'select',
              required: true,
              options: [
                'SUBMITTED',
                'UNDER_REVIEW',
                'RETURNED_FOR_CORRECTION',
                'APPROVED',
                'REJECTED',
                'COMPLETED',
                'CANCELLED',
              ].map((value) => ({ value, label: value })),
            },
            { name: 'reason', label: t.common.reason, emptyAsNull: true },
          ]}
        />
      </HrPanel>
      <HrPanel title={t.requests.letters}>
        <HrTable
          headers={[
            t.common.reference,
            t.common.employee,
            t.requests.letterType,
            t.requests.language,
            t.common.issuedAt,
            t.common.status,
            t.common.reprint,
          ]}
          rows={letterRows.map((row) => [
            text(row['referenceNumber']),
            employeeLabel(
              {
                employeeNumber: text(child(row, 'employee')['employeeNumber']),
                nameEn: text(child(row, 'employee')['nameEn']),
                nameAr: text(child(row, 'employee')['nameAr']),
              },
              locale,
            ),
            text(row['letterTypeCode']),
            text(row['language']),
            isoDate(text(row['issuedAt'])),
            <StatusPill key={text(row['id'])} value={text(row['status'])} />,
            text(row['reprintCount']),
          ])}
          empty={t.common.noRecords}
        />
        <HrActionForm
          endpoint="/api/v1/admin/hr/letters"
          csrfToken={csrfToken}
          submitLabel={t.requests.issueLetter}
          successMessage={t.messages.created}
          fields={[
            {
              name: 'employeeId',
              label: t.common.employee,
              type: 'select',
              required: true,
              options: employeeOptions(employeeRows, locale),
            },
            {
              name: 'requestId',
              label: t.requests.requests,
              type: 'select',
              options: requestRows
                .filter((row) => ['APPROVED', 'COMPLETED'].includes(text(row['status'])))
                .map((row) => ({ value: text(row['id']), label: text(row['referenceNumber']) })),
              emptyAsNull: true,
            },
            { name: 'letterTypeCode', label: t.requests.letterType, required: true },
            {
              name: 'language',
              label: t.requests.language,
              type: 'select',
              required: true,
              options: [
                { value: 'ar', label: 'العربية' },
                { value: 'en', label: 'English' },
              ],
              defaultValue: 'ar',
            },
            { name: 'content', label: t.requests.content, type: 'textarea', required: true },
          ]}
        />
        <HrActionForm
          endpoint="/api/v1/admin/hr/letters/0/actions"
          csrfToken={csrfToken}
          submitLabel={t.requests.letterActions}
          successMessage={t.messages.saved}
          fields={[
            {
              name: 'letterId',
              label: t.requests.letters,
              type: 'select',
              required: true,
              options: letterRows.map((row) => ({
                value: text(row['id']),
                label: `${text(row['referenceNumber'])} — ${text(row['status'])}`,
              })),
            },
            {
              name: 'action',
              label: t.common.actions,
              type: 'select',
              required: true,
              options: ['REPRINT', 'CANCEL', 'SUPERSEDE'].map((value) => ({ value, label: value })),
            },
            { name: 'reason', label: t.common.reason, required: true },
            {
              name: 'replacementLetterId',
              label: t.requests.replacementLetter,
              type: 'select',
              options: letterRows.map((row) => ({
                value: text(row['id']),
                label: text(row['referenceNumber']),
              })),
              emptyAsNull: true,
            },
          ]}
        />
      </HrPanel>
    </div>
  );
}

export function DocumentsPanel({ locale, t }: HrPanelProps) {
  const { data } = useHrFetch<Row>('/api/v1/admin/hr/employees');
  const rows = records(data?.['employees']);
  return (
    <HrPanel title={t.documents.title} subtitle={t.documents.subtitle}>
      <p className="text-sm text-slate-600">{t.messages.uploadHint}</p>
      <HrTable
        headers={[t.employees.employeeNumber, t.common.employee, t.common.branch, t.common.actions]}
        rows={rows.map((row) => [
          text(row['employeeNumber']),
          labelName({ nameEn: text(row['nameEn']), nameAr: text(row['nameAr']) }, locale),
          branchName(child(row, 'branch'), locale),
          <Link
            key={text(row['id'])}
            href={`/${locale}/admin/hr/employees/${text(row['id'])}`}
            className="text-brand underline"
          >
            {t.documents.upload}
          </Link>,
        ])}
        empty={t.common.noRecords}
      />
    </HrPanel>
  );
}

export function ReportsPanel({ locale, t, options }: HrPanelProps) {
  const [report, setReport] = useState('EMPLOYEE_DIRECTORY');
  const [branchId, setBranchId] = useState(options.branches[0]?.id ?? '');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [url, setUrl] = useState('');
  const { data, loading, error } = useHrFetch<Row>(url || null);
  const columns = Array.isArray(data?.['columns']) ? (data?.['columns'] as string[]) : [];
  const rows = records(data?.['rows']);
  const labels: Record<string, string> = {
    EMPLOYEE_DIRECTORY: t.reports.employeeDirectory,
    HEADCOUNT_BY_BRANCH: t.reports.headcountByBranch,
    EMPLOYEES_BY_DEPARTMENT: t.reports.employeesByDepartment,
    EMPLOYEES_BY_JOB_TITLE: t.reports.employeesByJobTitle,
    EMPLOYMENT_STATUS: t.reports.employmentStatus,
    CONTRACT_EXPIRY: t.reports.contractExpiry,
    TRANSFERS: t.reports.transfers,
    ATTENDANCE_SUMMARY: t.reports.attendanceSummary,
    LATE_AND_ABSENCE: t.reports.lateAndAbsence,
    LEAVE_BALANCES: t.reports.leaveBalances,
    LEAVE_REQUESTS: t.reports.leaveRequests,
    OVERTIME: t.reports.overtime,
    TRAINING_PARTICIPATION: t.reports.trainingParticipation,
    EVALUATION_STATUS: t.reports.evaluationStatus,
    DOCUMENT_COMPLETENESS: t.reports.documentCompleteness,
  };
  const params = new URLSearchParams({ report });
  if (branchId) params.set('branchId', branchId);
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  return (
    <HrPanel title={t.reports.title} subtitle={t.reports.subtitle}>
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs font-medium text-slate-600">
          {t.reports.report}
          <select
            value={report}
            onChange={(event) => setReport(event.target.value)}
            className="mt-1 block rounded-md border border-slate-300 px-3 py-2 text-sm"
          >
            {Object.entries(labels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-slate-600">
          {t.common.branch}
          <select
            value={branchId}
            onChange={(event) => setBranchId(event.target.value)}
            className="mt-1 block rounded-md border border-slate-300 px-3 py-2 text-sm"
          >
            {optionList(options.branches, locale).map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-slate-600">
          {t.common.from}
          <input
            type="date"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
            className="mt-1 block rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <label className="text-xs font-medium text-slate-600">
          {t.common.to}
          <input
            type="date"
            value={to}
            onChange={(event) => setTo(event.target.value)}
            className="mt-1 block rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <button
          type="button"
          onClick={() => setUrl(`/api/v1/admin/hr/reports?${params.toString()}`)}
          className="rounded-md bg-slate-900 px-3 py-2 text-sm font-semibold text-white"
        >
          {t.reports.generate}
        </button>
        {url ? (
          <a
            href={`${url}&format=csv`}
            className="rounded-md border border-slate-300 px-3 py-2 text-sm"
          >
            {t.reports.exportCsv}
          </a>
        ) : null}
      </div>
      {loading ? <p className="text-sm text-slate-500">{t.common.loading}</p> : null}
      {error ? <p className="text-sm text-rose-700">{error}</p> : null}
      {data ? (
        <HrTable
          headers={columns}
          rows={rows.map((row) => columns.map((column) => text(row[column]) || '—'))}
          empty={t.reports.empty}
        />
      ) : null}
    </HrPanel>
  );
}

export function PerformancePanel({ locale, t, options, csrfToken }: HrPanelProps) {
  const periods = useHrFetch<Row>('/api/v1/admin/hr/evaluation-periods');
  const templates = useHrFetch<Row>('/api/v1/admin/hr/evaluation-templates');
  const periodRows = records(periods.data?.['periods']);
  const templateRows = records(templates.data?.['templates']);
  return (
    <div className="space-y-4">
      <HrPanel title={t.performance.periods} subtitle={t.performance.subtitle}>
        <HrTable
          headers={[
            t.common.code,
            t.common.nameEn,
            t.common.startDate,
            t.common.endDate,
            t.common.status,
          ]}
          rows={periodRows.map((row) => [
            text(row['code']),
            text(row['nameEn']),
            isoDate(text(row['startDate'])),
            isoDate(text(row['endDate'])),
            <StatusPill key={text(row['id'])} value={text(row['status'])} />,
          ])}
          empty={t.common.noRecords}
        />
        <HrActionForm
          endpoint="/api/v1/admin/hr/evaluation-periods"
          csrfToken={csrfToken}
          submitLabel={t.performance.createPeriod}
          successMessage={t.messages.created}
          fields={[
            {
              name: 'branchId',
              label: t.common.branch,
              type: 'select',
              required: true,
              options: optionList(options.branches, locale),
            },
            { name: 'code', label: t.common.code, required: true, help: t.common.codeHint },
            { name: 'nameEn', label: t.common.nameEn, required: true },
            { name: 'nameAr', label: t.common.nameAr, required: true },
            { name: 'startDate', label: t.common.startDate, type: 'date', required: true },
            { name: 'endDate', label: t.common.endDate, type: 'date', required: true },
            {
              name: 'status',
              label: t.common.status,
              type: 'select',
              options: ['DRAFT', 'OPEN', 'CLOSED'].map((value) => ({ value, label: value })),
              defaultValue: 'DRAFT',
            },
          ]}
        />
      </HrPanel>
      <HrPanel title={t.performance.templates}>
        <HrTable
          headers={[
            t.common.code,
            t.common.nameEn,
            t.performance.appliesToTeaching,
            t.common.status,
          ]}
          rows={templateRows.map((row) => [
            text(row['code']),
            text(row['nameEn']),
            row['appliesToTeaching'] ? '✓' : '—',
            row['isActive'] ? t.common.active : t.common.inactive,
          ])}
          empty={t.common.noRecords}
        />
        <HrActionForm
          endpoint="/api/v1/admin/hr/evaluation-templates"
          csrfToken={csrfToken}
          submitLabel={t.performance.createTemplate}
          successMessage={t.messages.created}
          fields={[
            {
              name: 'branchId',
              label: t.common.branch,
              type: 'select',
              required: true,
              options: optionList(options.branches, locale),
            },
            { name: 'code', label: t.common.code, required: true, help: t.common.codeHint },
            { name: 'nameEn', label: t.common.nameEn, required: true },
            { name: 'nameAr', label: t.common.nameAr, required: true },
            {
              name: 'description',
              label: t.performance.description,
              type: 'textarea',
              emptyAsNull: true,
            },
            { name: 'appliesToTeaching', label: t.performance.appliesToTeaching, type: 'checkbox' },
          ]}
        />
        <HrActionForm
          endpoint="/api/v1/admin/hr/evaluation-criteria"
          csrfToken={csrfToken}
          submitLabel={t.performance.createCriterion}
          successMessage={t.messages.created}
          fields={[
            {
              name: 'templateId',
              label: t.common.template,
              type: 'select',
              required: true,
              options: templateRows.map((row) => ({
                value: text(row['id']),
                label: text(row['nameEn']),
              })),
            },
            { name: 'code', label: t.common.code, required: true, help: t.common.codeHint },
            { name: 'nameEn', label: t.common.nameEn, required: true },
            { name: 'nameAr', label: t.common.nameAr, required: true },
            {
              name: 'description',
              label: t.performance.description,
              type: 'textarea',
              emptyAsNull: true,
            },
            {
              name: 'maxScore',
              label: t.performance.maxScore,
              type: 'number',
              required: true,
              defaultValue: 5,
            },
            {
              name: 'weight',
              label: t.common.weight,
              type: 'number',
              required: true,
              defaultValue: 1,
            },
            { name: 'sortOrder', label: t.performance.sortOrder, type: 'number' },
          ]}
        />
      </HrPanel>
    </div>
  );
}

export function EvaluationsPanel({ locale, t, options, csrfToken }: HrPanelProps) {
  const evaluations = useHrFetch<Row>('/api/v1/admin/hr/evaluations');
  const periods = useHrFetch<Row>('/api/v1/admin/hr/evaluation-periods');
  const templates = useHrFetch<Row>('/api/v1/admin/hr/evaluation-templates');
  const rows = records(evaluations.data?.['evaluations']);
  const periodRows = records(periods.data?.['periods']);
  const templateRows = records(templates.data?.['templates']);
  const employeeRows = options.employees as unknown as Row[];
  return (
    <div className="space-y-4">
      <HrPanel title={t.evaluations.title} subtitle={t.evaluations.subtitle}>
        <HrTable
          headers={[
            t.common.employee,
            t.common.period,
            t.common.template,
            t.common.status,
            t.evaluations.overallScore,
          ]}
          rows={rows.map((row) => [
            employeeLabel(
              {
                employeeNumber: text(child(row, 'employee')['employeeNumber']),
                nameEn: text(child(row, 'employee')['nameEn']),
                nameAr: text(child(row, 'employee')['nameAr']),
              },
              locale,
            ),
            branchName(child(row, 'period'), locale),
            branchName(child(row, 'template'), locale),
            <StatusPill key={text(row['id'])} value={text(row['status'])} />,
            text(row['overallScore']) || '—',
          ])}
          empty={t.common.noRecords}
        />
        <HrActionForm
          endpoint="/api/v1/admin/hr/evaluations"
          csrfToken={csrfToken}
          submitLabel={t.evaluations.create}
          successMessage={t.messages.created}
          fields={[
            {
              name: 'employeeId',
              label: t.common.employee,
              type: 'select',
              required: true,
              options: employeeOptions(employeeRows, locale),
            },
            {
              name: 'periodId',
              label: t.common.period,
              type: 'select',
              required: true,
              options: optionList(periodRows, locale),
            },
            {
              name: 'templateId',
              label: t.common.template,
              type: 'select',
              required: true,
              options: optionList(templateRows, locale),
            },
            {
              name: 'reviewerUserId',
              label: t.evaluations.reviewer,
              type: 'select',
              options: options.users.map((user) => ({
                value: user.id,
                label: `${user.nameEn} — ${user.email}`,
              })),
              emptyAsNull: true,
            },
            {
              name: 'status',
              label: t.common.status,
              type: 'select',
              options: ['DRAFT', 'SELF_ASSESSMENT', 'SUBMITTED', 'UNDER_REVIEW'].map((value) => ({
                value,
                label: value,
              })),
              defaultValue: 'DRAFT',
            },
            {
              name: 'reviewerComment',
              label: t.evaluations.reviewerComment,
              type: 'textarea',
              emptyAsNull: true,
            },
            {
              name: 'finalComment',
              label: t.evaluations.finalComment,
              type: 'textarea',
              emptyAsNull: true,
            },
          ]}
        />
      </HrPanel>
      <HrPanel title={t.evaluations.scores}>
        <HrActionForm
          endpoint="/api/v1/admin/hr/evaluations/0/scores"
          csrfToken={csrfToken}
          submitLabel={t.evaluations.submitScores}
          successMessage={t.messages.saved}
          fields={[
            {
              name: 'evaluationId',
              label: t.evaluations.title,
              type: 'select',
              required: true,
              options: rows.map((row) => ({
                value: text(row['id']),
                label: `${text(child(row, 'employee')['nameEn'])} — ${text(row['status'])}`,
              })),
            },
            {
              name: 'criterionId',
              label: t.evaluations.criterion,
              type: 'select',
              required: true,
              options: optionList(options.evaluationCriteria as unknown as Row[], locale),
            },
            {
              name: 'selfScore',
              label: t.evaluations.selfScore,
              type: 'number',
              emptyAsNull: true,
            },
            {
              name: 'reviewerScore',
              label: t.evaluations.reviewerScore,
              type: 'number',
              emptyAsNull: true,
            },
            { name: 'comment', label: t.common.notes, type: 'textarea', emptyAsNull: true },
          ]}
        />
      </HrPanel>
      <HrPanel title={t.evaluations.transition}>
        <HrActionForm
          endpoint="/api/v1/admin/hr/evaluations/0/status"
          csrfToken={csrfToken}
          submitLabel={t.evaluations.transition}
          successMessage={t.messages.saved}
          fields={[
            {
              name: 'evaluationId',
              label: t.evaluations.title,
              type: 'select',
              required: true,
              options: rows.map((row) => ({
                value: text(row['id']),
                label: `${text(child(row, 'employee')['nameEn'])} — ${text(row['status'])}`,
              })),
            },
            {
              name: 'status',
              label: t.common.status,
              type: 'select',
              required: true,
              options: ['SELF_ASSESSMENT', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED'].map(
                (value) => ({ value, label: value }),
              ),
            },
            { name: 'reason', label: t.common.reason, emptyAsNull: true },
          ]}
        />
      </HrPanel>
    </div>
  );
}

export function TrainingPanel({ locale, t, options, csrfToken }: HrPanelProps) {
  const courses = useHrFetch<Row>('/api/v1/admin/hr/training/courses');
  const attendees = useHrFetch<Row>('/api/v1/admin/hr/training/attendees');
  const plans = useHrFetch<Row>('/api/v1/admin/hr/training/plans');
  const courseRows = records(courses.data?.['courses']);
  const attendeeRows = records(attendees.data?.['attendees']);
  const planRows = records(plans.data?.['plans']);
  const employeeRows = options.employees as unknown as Row[];
  return (
    <div className="space-y-4">
      <HrPanel title={t.training.courses} subtitle={t.training.subtitle}>
        <HrTable
          headers={[
            t.common.code,
            t.training.titleEn,
            t.training.provider,
            t.common.startDate,
            t.common.endDate,
            t.common.status,
          ]}
          rows={courseRows.map((row) => [
            text(row['code']),
            text(row['titleEn']),
            text(row['provider']),
            isoDate(text(row['startDate'])),
            isoDate(text(row['endDate'])) || '—',
            <StatusPill key={text(row['id'])} value={text(row['status'])} />,
          ])}
          empty={t.common.noRecords}
        />
        <HrActionForm
          endpoint="/api/v1/admin/hr/training/courses"
          csrfToken={csrfToken}
          submitLabel={t.training.createCourse}
          successMessage={t.messages.created}
          columns={3}
          fields={[
            {
              name: 'branchId',
              label: t.common.branch,
              type: 'select',
              required: true,
              options: optionList(options.branches, locale),
            },
            { name: 'code', label: t.common.code, required: true, help: t.common.codeHint },
            { name: 'titleEn', label: t.training.titleEn, required: true },
            { name: 'titleAr', label: t.training.titleAr, required: true },
            { name: 'provider', label: t.training.provider, required: true },
            { name: 'category', label: t.training.category, required: true },
            { name: 'startDate', label: t.common.startDate, type: 'date', required: true },
            { name: 'endDate', label: t.common.endDate, type: 'date', emptyAsNull: true },
            {
              name: 'durationHours',
              label: t.training.durationHours,
              type: 'number',
              emptyAsNull: true,
            },
            {
              name: 'deliveryMethod',
              label: t.training.deliveryMethod,
              type: 'select',
              required: true,
              options: ['ONSITE', 'ONLINE', 'HYBRID'].map((value) => ({ value, label: value })),
            },
            { name: 'location', label: t.common.location, emptyAsNull: true },
            {
              name: 'status',
              label: t.common.status,
              type: 'select',
              options: ['PLANNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'].map((value) => ({
                value,
                label: value,
              })),
              defaultValue: 'PLANNED',
            },
            { name: 'description', label: t.common.notes, type: 'textarea', emptyAsNull: true },
          ]}
        />
      </HrPanel>
      <HrPanel title={t.training.attendees}>
        <HrTable
          headers={[
            t.common.employee,
            t.training.courses,
            t.training.completionStatus,
            t.training.certificateReference,
            t.common.score,
          ]}
          rows={attendeeRows.map((row) => [
            employeeLabel(
              {
                employeeNumber: text(child(row, 'employee')['employeeNumber']),
                nameEn: text(child(row, 'employee')['nameEn']),
                nameAr: text(child(row, 'employee')['nameAr']),
              },
              locale,
            ),
            text(child(row, 'course')['titleEn']),
            text(row['completionStatus']),
            text(row['certificateReference']) || '—',
            text(row['score']) || '—',
          ])}
          empty={t.common.noRecords}
        />
        <HrActionForm
          endpoint="/api/v1/admin/hr/training/attendees"
          csrfToken={csrfToken}
          submitLabel={t.training.addAttendee}
          successMessage={t.messages.saved}
          fields={[
            {
              name: 'courseId',
              label: t.training.courses,
              type: 'select',
              required: true,
              options: courseRows.map((row) => ({
                value: text(row['id']),
                label: text(row['titleEn']),
              })),
            },
            {
              name: 'employeeId',
              label: t.common.employee,
              type: 'select',
              required: true,
              options: employeeOptions(employeeRows, locale),
            },
            {
              name: 'completionStatus',
              label: t.training.completionStatus,
              type: 'select',
              options: ['REGISTERED', 'ATTENDED', 'COMPLETED', 'FAILED', 'CANCELLED'].map(
                (value) => ({ value, label: value }),
              ),
              defaultValue: 'REGISTERED',
            },
            {
              name: 'certificateReference',
              label: t.training.certificateReference,
              emptyAsNull: true,
            },
            { name: 'score', label: t.common.score, type: 'number', emptyAsNull: true },
            { name: 'feedback', label: t.training.feedback, type: 'textarea', emptyAsNull: true },
          ]}
        />
      </HrPanel>
      <HrPanel title={t.training.plans}>
        <HrTable
          headers={[
            t.common.employee,
            t.training.planTitleEn,
            t.training.targetDate,
            t.common.status,
          ]}
          rows={planRows.map((row) => [
            employeeLabel(
              {
                employeeNumber: text(child(row, 'employee')['employeeNumber']),
                nameEn: text(child(row, 'employee')['nameEn']),
                nameAr: text(child(row, 'employee')['nameAr']),
              },
              locale,
            ),
            text(row['titleEn']),
            isoDate(text(row['targetDate'])) || '—',
            <StatusPill key={text(row['id'])} value={text(row['status'])} />,
          ])}
          empty={t.common.noRecords}
        />
        <HrActionForm
          endpoint="/api/v1/admin/hr/training/plans"
          csrfToken={csrfToken}
          submitLabel={t.training.addPlan}
          successMessage={t.messages.created}
          fields={[
            {
              name: 'employeeId',
              label: t.common.employee,
              type: 'select',
              required: true,
              options: employeeOptions(employeeRows, locale),
            },
            { name: 'titleEn', label: t.training.planTitleEn, required: true },
            { name: 'titleAr', label: t.training.planTitleAr, required: true },
            { name: 'targetDate', label: t.training.targetDate, type: 'date', emptyAsNull: true },
            {
              name: 'status',
              label: t.common.status,
              type: 'select',
              options: ['PLANNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'].map((value) => ({
                value,
                label: value,
              })),
              defaultValue: 'PLANNED',
            },
            { name: 'description', label: t.common.notes, type: 'textarea', emptyAsNull: true },
          ]}
        />
      </HrPanel>
    </div>
  );
}

export function LeaveTypesPanel({ locale, t, options, csrfToken }: HrPanelProps) {
  const types = useHrFetch<Row>('/api/v1/admin/hr/leave-types');
  const policies = useHrFetch<Row>('/api/v1/admin/hr/leave-policies');
  const typeRows = records(types.data?.['items']);
  const policyRows = records(policies.data?.['items']);
  return (
    <div className="space-y-4">
      <HrPanel title={t.leaveTypes.title} subtitle={t.leaveTypes.subtitle}>
        <HrTable
          headers={[
            t.common.code,
            t.common.nameEn,
            t.common.nameAr,
            t.common.category,
            t.leaveTypes.requiresDocument,
            t.leaveTypes.allowPartialDay,
            t.leaveTypes.isPaid,
          ]}
          rows={typeRows.map((row) => [
            text(row['code']),
            text(row['nameEn']),
            text(row['nameAr']),
            text(row['category']),
            row['requiresDocument'] ? '✓' : '—',
            row['allowPartialDay'] ? '✓' : '—',
            row['isPaid'] ? '✓' : '—',
          ])}
          empty={t.common.noRecords}
        />
        <HrActionForm
          endpoint="/api/v1/admin/hr/leave-types"
          csrfToken={csrfToken}
          submitLabel={t.common.create}
          successMessage={t.messages.created}
          fields={[
            {
              name: 'branchId',
              label: t.common.branch,
              type: 'select',
              required: true,
              options: optionList(options.branches, locale),
            },
            { name: 'code', label: t.common.code, required: true, help: t.common.codeHint },
            { name: 'nameEn', label: t.common.nameEn, required: true },
            { name: 'nameAr', label: t.common.nameAr, required: true },
            {
              name: 'category',
              label: t.common.category,
              type: 'select',
              required: true,
              options: [
                'ANNUAL',
                'SICK',
                'EMERGENCY',
                'UNPAID',
                'MATERNITY',
                'PATERNITY',
                'OFFICIAL',
                'OTHER',
              ].map((value) => ({ value, label: value })),
            },
            { name: 'requiresDocument', label: t.leaveTypes.requiresDocument, type: 'checkbox' },
            {
              name: 'allowPartialDay',
              label: t.leaveTypes.allowPartialDay,
              type: 'checkbox',
              defaultValue: true,
            },
            { name: 'isPaid', label: t.leaveTypes.isPaid, type: 'checkbox', defaultValue: true },
          ]}
        />
      </HrPanel>
      <HrPanel title={t.leaveTypes.policy}>
        <HrTable
          headers={[
            t.common.leaveType,
            t.leaveTypes.entitlementDays,
            t.leaveTypes.accrualPeriod,
            t.leaveTypes.maxCarryOver,
            t.leaveTypes.minNotice,
            t.leaveTypes.maxConsecutive,
          ]}
          rows={policyRows.map((row) => [
            branchName(child(row, 'leaveType'), locale),
            text(row['entitlementDays']),
            text(row['accrualPeriod']),
            text(row['maxCarryOverDays']),
            text(row['minNoticeDays']),
            text(row['maxConsecutiveDays']) || '—',
          ])}
          empty={t.common.noRecords}
        />
        <HrActionForm
          endpoint="/api/v1/admin/hr/leave-policies"
          csrfToken={csrfToken}
          submitLabel={t.common.create}
          successMessage={t.messages.created}
          fields={[
            {
              name: 'branchId',
              label: t.common.branch,
              type: 'select',
              required: true,
              options: optionList(options.branches, locale),
            },
            {
              name: 'leaveTypeId',
              label: t.common.leaveType,
              type: 'select',
              required: true,
              options: optionList(options.leaveTypes, locale),
            },
            {
              name: 'employmentTypeId',
              label: t.common.employmentType,
              type: 'select',
              options: optionList(options.employmentTypes, locale),
              emptyAsNull: true,
            },
            {
              name: 'entitlementDays',
              label: t.leaveTypes.entitlementDays,
              type: 'number',
              required: true,
            },
            {
              name: 'accrualPeriod',
              label: t.leaveTypes.accrualPeriod,
              type: 'select',
              required: true,
              options: ['NONE', 'MONTHLY', 'QUARTERLY', 'ANNUAL'].map((value) => ({
                value,
                label: value,
              })),
              defaultValue: 'NONE',
            },
            {
              name: 'maxCarryOverDays',
              label: t.leaveTypes.maxCarryOver,
              type: 'number',
              required: true,
            },
            {
              name: 'minNoticeDays',
              label: t.leaveTypes.minNotice,
              type: 'number',
              required: true,
            },
            {
              name: 'maxConsecutiveDays',
              label: t.leaveTypes.maxConsecutive,
              type: 'number',
              emptyAsNull: true,
            },
            { name: 'requiresDocument', label: t.leaveTypes.requiresDocument, type: 'checkbox' },
          ]}
        />
      </HrPanel>
    </div>
  );
}
