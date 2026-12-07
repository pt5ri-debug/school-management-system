'use client';

import type { Dictionary } from '@sms/i18n';
import type { TransportationPageOptions } from '@/lib/transportation/page-options';
import {
  ActionForm,
  Panel,
  PromptActionButton,
  Table,
  isoDate,
  labelName,
  studentName,
} from './transportation-admin';

export function SubscriptionsPanel({
  locale,
  t,
  options,
  csrfToken,
  canManage,
  canApprove,
}: {
  locale: 'en' | 'ar';
  t: Dictionary['admin']['transportation'];
  options: TransportationPageOptions;
  csrfToken: string;
  canManage: boolean;
  canApprove: boolean;
}) {
  const branchOptions = options.branches.map((branch) => ({
    value: branch.id,
    label: labelName(branch, locale),
  }));
  const yearOptions = options.years.map((year) => ({ value: year.id, label: year.name }));
  const studentOptions = options.students.map((student) => ({
    value: student.id,
    label: studentName(student, locale),
  }));
  const routeOptions = options.routes.map((route) => ({
    value: route.id,
    label: `${route.code} — ${route.nameEn}`,
  }));
  const stopOptions = options.routes.flatMap((route) =>
    route.stops.map((stop) => ({
      value: stop.id,
      label: `${route.code} · ${stop.sequence}. ${locale === 'ar' ? stop.nameAr : stop.nameEn}`,
    })),
  );

  return (
    <Panel title={t.subscriptions.title} subtitle={t.subscriptions.subtitle}>
      <Table
        headers={[
          t.subscriptions.student,
          t.subscriptions.route,
          t.subscriptions.period,
          t.subscriptions.pickup,
          t.subscriptions.dropoff,
          t.subscriptions.startDate,
          t.subscriptions.endDate,
          t.common.status,
          t.common.actions,
        ]}
        rows={options.subscriptions.map((subscription) => [
          studentName(subscription.student, locale),
          subscription.route.code,
          subscription.servicePeriod,
          subscription.pickupStop.nameEn,
          subscription.dropoffStop.nameEn,
          isoDate(subscription.startDate),
          isoDate(subscription.endDate),
          subscription.status,
          <span key="actions" className="flex flex-wrap gap-1">
            {canApprove && subscription.status === 'PENDING_APPROVAL' ? (
              <PromptActionButton
                endpoint={`/api/v1/admin/transportation/subscriptions/${subscription.id}/actions`}
                label={t.subscriptions.approve}
                csrfToken={csrfToken}
                action="APPROVE"
                promptLabel={t.common.reason}
                tone="green"
              />
            ) : null}
            {canManage && subscription.status === 'ACTIVE' ? (
              <PromptActionButton
                endpoint={`/api/v1/admin/transportation/subscriptions/${subscription.id}/actions`}
                label={t.subscriptions.suspend}
                csrfToken={csrfToken}
                action="SUSPEND"
                promptLabel={t.common.reason}
                tone="amber"
              />
            ) : null}
            {canManage && subscription.status === 'SUSPENDED' ? (
              <PromptActionButton
                endpoint={`/api/v1/admin/transportation/subscriptions/${subscription.id}/actions`}
                label={t.subscriptions.resume}
                csrfToken={csrfToken}
                action="RESUME"
                promptLabel={t.common.reason}
                tone="green"
              />
            ) : null}
            {canManage && subscription.status !== 'CANCELLED' ? (
              <PromptActionButton
                endpoint={`/api/v1/admin/transportation/subscriptions/${subscription.id}/actions`}
                label={t.subscriptions.cancel}
                csrfToken={csrfToken}
                action="CANCEL"
                promptLabel={t.common.reason}
                tone="red"
              />
            ) : null}
          </span>,
        ])}
        empty={t.common.noRecords}
      />
      {canManage ? (
        <ActionForm
          endpoint="/api/v1/admin/transportation/subscriptions"
          csrfToken={csrfToken}
          submitLabel={t.subscriptions.addSubscription}
          successMessage={t.subscriptions.subscriptionSaved}
          fields={[
            {
              name: 'branchId',
              label: t.common.branch,
              type: 'select',
              required: true,
              options: branchOptions,
            },
            {
              name: 'academicYearId',
              label: t.common.academicYear,
              type: 'select',
              required: true,
              options: yearOptions,
            },
            {
              name: 'studentId',
              label: t.subscriptions.student,
              type: 'select',
              required: true,
              options: studentOptions,
            },
            {
              name: 'routeId',
              label: t.subscriptions.route,
              type: 'select',
              required: true,
              options: routeOptions,
            },
            {
              name: 'pickupStopId',
              label: t.subscriptions.pickup,
              type: 'select',
              required: true,
              options: stopOptions,
            },
            {
              name: 'dropoffStopId',
              label: t.subscriptions.dropoff,
              type: 'select',
              required: true,
              options: stopOptions,
            },
            {
              name: 'servicePeriod',
              label: t.subscriptions.period,
              type: 'select',
              required: true,
              defaultValue: 'BOTH',
              options: ['MORNING', 'AFTERNOON', 'BOTH'].map((value) => ({ value, label: value })),
            },
            { name: 'startDate', label: t.subscriptions.startDate, type: 'date', required: true },
            { name: 'endDate', label: t.subscriptions.endDate, type: 'date', required: true },
            {
              name: 'exceptionReason',
              label: t.subscriptions.exceptionReason,
              type: 'textarea',
              emptyAsNull: true,
            },
            { name: 'notes', label: t.common.notes, type: 'textarea', emptyAsNull: true },
          ]}
        />
      ) : null}
    </Panel>
  );
}
