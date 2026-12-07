'use client';

import type { Dictionary } from '@sms/i18n';
import { HrPanel, HrTable, StatusPill, isoDate, isoDateTime, useHrFetch } from './hr-ui';

type Row = Record<string, unknown>;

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

export function HrPortal({ dictionary }: { dictionary: Dictionary }) {
  const t = dictionary.admin.hr;
  const { data, loading, error } = useHrFetch<Row>('/api/v1/hr/me');
  if (loading) return <p className="p-6 text-sm text-slate-500">{t.common.loading}</p>;
  if (error) {
    return (
      <div className="space-y-2 p-6">
        <h1 className="text-2xl font-semibold text-slate-900">{t.portal.title}</h1>
        <p className="text-sm text-rose-700">{error}</p>
        <p className="text-sm text-slate-600">{t.portal.notLinked}</p>
      </div>
    );
  }
  const employee = record(data?.['employee']);
  if (!employee['id']) {
    return <p className="p-6 text-sm text-slate-600">{t.portal.notLinked}</p>;
  }
  const balances = records(data?.['leaveBalances']);
  const attendance = records(data?.['attendance']);
  const leaves = records(data?.['leaveRequests']);
  const training = records(data?.['trainingAttendees']);
  const documents = records(data?.['documents']);
  const letters = records(data?.['letters']);
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">{t.portal.title}</h1>
        <p className="mt-1 text-sm text-slate-600">{t.portal.subtitle}</p>
      </div>
      <HrPanel title={t.employees.editTitle}>
        <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <Info label={t.employees.employeeNumber} value={text(employee['employeeNumber'])} />
          <Info label={t.common.branch} value={text(child(employee, 'branch')['nameEn'])} />
          <Info label={t.common.department} value={text(child(employee, 'department')['nameEn'])} />
          <Info label={t.common.jobTitle} value={text(child(employee, 'jobTitle')['nameEn'])} />
          <Info
            label={t.common.employmentStatus}
            value={text(child(employee, 'employmentStatus')['nameEn'])}
          />
          <Info label={t.common.hireDate} value={isoDate(text(employee['hireDate']))} />
          <Info label={t.employees.workEmail} value={text(employee['workEmail'])} />
          <Info label={t.common.phone} value={text(employee['phone'])} />
        </div>
      </HrPanel>
      <HrPanel title={t.portal.myLeaves}>
        <HrTable
          headers={[
            t.common.leaveType,
            t.leaves.periodKey,
            t.leaves.entitledDays,
            t.leaves.usedDays,
            t.leaves.pendingDays,
            t.leaves.availableDays,
          ]}
          rows={balances.map((row) => [
            text(child(row, 'leaveType')['nameEn']),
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
        <HrTable
          headers={[
            t.common.leaveType,
            t.common.startDate,
            t.common.endDate,
            t.common.days,
            t.common.status,
          ]}
          rows={leaves.map((row) => [
            text(child(row, 'leaveType')['nameEn']),
            isoDate(text(row['startDate'])),
            isoDate(text(row['endDate'])),
            text(row['days']),
            <StatusPill key={text(row['id'])} value={text(row['status'])} />,
          ])}
          empty={t.common.noRecords}
        />
      </HrPanel>
      <HrPanel title={t.portal.myAttendance}>
        <HrTable
          headers={[
            t.common.date,
            t.attendance.checkIn,
            t.attendance.checkOut,
            t.common.status,
            t.attendance.overtimeMinutes,
          ]}
          rows={attendance.map((row) => [
            isoDate(text(row['attendanceDate'])),
            isoDateTime(text(row['checkInAt'])) || '—',
            isoDateTime(text(row['checkOutAt'])) || '—',
            <StatusPill key={text(row['id'])} value={text(row['status'])} />,
            text(row['overtimeMinutes']),
          ])}
          empty={t.common.noRecords}
        />
      </HrPanel>
      <HrPanel title={t.portal.myTraining}>
        <HrTable
          headers={[
            t.training.courses,
            t.common.startDate,
            t.training.completionStatus,
            t.common.score,
          ]}
          rows={training.map((row) => [
            text(child(row, 'course')['titleEn']),
            isoDate(text(child(row, 'course')['startDate'])),
            text(row['completionStatus']),
            text(row['score']) || '—',
          ])}
          empty={t.common.noRecords}
        />
      </HrPanel>
      <HrPanel title={t.portal.myDocuments}>
        <HrTable
          headers={[
            t.documents.titleField,
            t.documents.category,
            t.documents.expiresAt,
            t.common.actions,
          ]}
          rows={documents.map((row) => [
            text(row['title']),
            text(child(row, 'category')['nameEn']),
            isoDate(text(row['expiresAt'])) || '—',
            <a
              key={text(row['id'])}
              href={`/api/v1/hr/me/documents/${text(row['id'])}/download`}
              className="text-brand underline"
            >
              {t.common.download}
            </a>,
          ])}
          empty={t.common.noRecords}
        />
      </HrPanel>
      <HrPanel title={t.portal.myLetters}>
        <HrTable
          headers={[t.common.reference, t.requests.letterType, t.common.issuedAt, t.common.status]}
          rows={letters.map((row) => [
            text(row['referenceNumber']),
            text(row['letterTypeCode']),
            isoDate(text(row['issuedAt'])),
            <StatusPill key={text(row['id'])} value={text(row['status'])} />,
          ])}
          empty={t.common.noRecords}
        />
      </HrPanel>
      <p className="text-sm text-slate-600">{t.messages.leaveApprovalRequired}</p>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
      <p className="font-medium text-slate-800">{value || '—'}</p>
    </div>
  );
}
