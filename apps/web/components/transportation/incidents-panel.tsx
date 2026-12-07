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

export function IncidentsPanel({
  locale,
  t,
  options,
  csrfToken,
  canManage,
  canReview,
}: {
  locale: 'en' | 'ar';
  t: Dictionary['admin']['transportation'];
  options: TransportationPageOptions;
  csrfToken: string;
  canManage: boolean;
  canReview: boolean;
}) {
  const branchOptions = options.branches.map((branch) => ({
    value: branch.id,
    label: labelName(branch, locale),
  }));
  const tripOptions = options.trips.map((trip) => ({
    value: trip.id,
    label: `${isoDate(trip.serviceDate)} · ${trip.route.code}`,
  }));
  const studentOptions = options.students.map((student) => ({
    value: student.id,
    label: studentName(student, locale),
  }));
  return (
    <Panel title={t.incidents.title} subtitle={t.incidents.subtitle}>
      <Table
        headers={[
          t.incidents.reference,
          t.incidents.occurredAt,
          t.incidents.type,
          t.incidents.severity,
          t.common.status,
          t.subscriptions.student,
          t.incidents.description,
          t.common.actions,
        ]}
        rows={options.incidents.map((incident) => [
          incident.reference,
          isoDate(incident.occurredAt),
          incident.type,
          incident.severity,
          incident.status,
          incident.student ? studentName(incident.student, locale) : '—',
          incident.description,
          <span key="actions" className="flex flex-wrap gap-1">
            {canManage ? (
              <PromptActionButton
                endpoint={`/api/v1/admin/transportation/incidents/${incident.id}`}
                label={t.incidents.escalate}
                csrfToken={csrfToken}
                action="ESCALATE"
                promptLabel={t.common.reason}
                tone="amber"
              />
            ) : null}
            {canReview ? (
              <PromptActionButton
                endpoint={`/api/v1/admin/transportation/incidents/${incident.id}`}
                label={t.incidents.resolve}
                csrfToken={csrfToken}
                action="RESOLVE"
                promptLabel={t.incidents.resolution}
                tone="green"
              />
            ) : null}
          </span>,
        ])}
        empty={t.common.noRecords}
      />
      {canManage ? (
        <ActionForm
          endpoint="/api/v1/admin/transportation/incidents"
          csrfToken={csrfToken}
          submitLabel={t.incidents.report}
          successMessage={t.incidents.incidentSaved}
          fields={[
            {
              name: 'branchId',
              label: t.common.branch,
              type: 'select',
              required: true,
              options: branchOptions,
            },
            {
              name: 'tripId',
              label: t.trips.title,
              type: 'select',
              options: tripOptions,
              emptyAsNull: true,
            },
            {
              name: 'studentId',
              label: t.subscriptions.student,
              type: 'select',
              options: studentOptions,
              emptyAsNull: true,
            },
            {
              name: 'type',
              label: t.incidents.type,
              type: 'select',
              required: true,
              options: [
                'STUDENT_NOT_PRESENT',
                'MISSED_STOP',
                'UNAUTHORIZED_PICKUP_CHANGE',
                'VEHICLE_BREAKDOWN',
                'DRIVER_REPLACEMENT',
                'ROUTE_DISRUPTION',
                'STUDENT_ILLNESS_OR_INJURY',
                'GUARDIAN_NOTIFICATION',
                'OTHER',
              ].map((value) => ({ value, label: value })),
            },
            {
              name: 'severity',
              label: t.incidents.severity,
              type: 'select',
              required: true,
              options: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map((value) => ({
                value,
                label: value,
              })),
            },
            { name: 'occurredAt', label: t.incidents.occurredAt, type: 'date', required: true },
            {
              name: 'description',
              label: t.incidents.description,
              type: 'textarea',
              required: true,
            },
            {
              name: 'actionTaken',
              label: t.incidents.actionTaken,
              type: 'textarea',
              emptyAsNull: true,
            },
          ]}
        />
      ) : null}
    </Panel>
  );
}
