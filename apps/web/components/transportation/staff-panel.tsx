'use client';

import type { Dictionary } from '@sms/i18n';
import type { TransportationPageOptions } from '@/lib/transportation/page-options';
import { ActionForm, Panel, Table, isoDate, labelName } from './transportation-admin';

export function StaffPanel({
  locale,
  t,
  options,
  csrfToken,
  canManage,
}: {
  locale: 'en' | 'ar';
  t: Dictionary['admin']['transportation'];
  options: TransportationPageOptions;
  csrfToken: string;
  canManage: boolean;
}) {
  const branchOptions = options.branches.map((branch) => ({
    value: branch.id,
    label: labelName(branch, locale),
  }));
  const staffOptions = options.staff.map((staff) => ({
    value: staff.id,
    label: `${staff.staffType} — ${labelName(staff.user, locale)}`,
  }));
  const vehicleOptions = options.vehicles.map((vehicle) => ({
    value: vehicle.id,
    label: `${vehicle.vehicleNumber} — ${vehicle.registrationPlate}`,
  }));
  const userOptions = options.users.map((user) => ({
    value: user.id,
    label: `${user.nameEn}${user.email ? ` — ${user.email}` : ''}`,
  }));
  return (
    <Panel title={t.staff.title} subtitle={t.staff.subtitle}>
      <Table
        headers={[
          t.staff.user,
          t.staff.staffType,
          t.common.branch,
          t.staff.licenseNumber,
          t.staff.licenseExpiry,
          t.common.status,
          t.staff.assignments,
        ]}
        rows={options.staff.map((staff) => [
          labelName(staff.user, locale),
          staff.staffType,
          labelName(staff.branch, locale),
          staff.licenseNumber ?? '—',
          isoDate(staff.licenseExpiry) || '—',
          staff.status,
          staff.vehicleAssignments.length,
        ])}
        empty={t.common.noRecords}
      />
      {canManage ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <ActionForm
            endpoint="/api/v1/admin/transportation/staff"
            csrfToken={csrfToken}
            submitLabel={t.staff.addStaff}
            successMessage={t.staff.staffSaved}
            fields={[
              {
                name: 'branchId',
                label: t.common.branch,
                type: 'select',
                required: true,
                options: branchOptions,
              },
              {
                name: 'userId',
                label: t.staff.user,
                type: 'select',
                required: true,
                options: userOptions,
              },
              {
                name: 'staffType',
                label: t.staff.staffType,
                type: 'select',
                required: true,
                options: [
                  { value: 'DRIVER', label: 'DRIVER' },
                  { value: 'SUPERVISOR', label: 'SUPERVISOR' },
                ],
              },
              { name: 'employeeReference', label: t.staff.employeeReference, emptyAsNull: true },
              { name: 'licenseNumber', label: t.staff.licenseNumber, emptyAsNull: true },
              { name: 'licenseClass', label: t.staff.licenseClass, emptyAsNull: true },
              {
                name: 'licenseExpiry',
                label: t.staff.licenseExpiry,
                type: 'date',
                emptyAsNull: true,
              },
              { name: 'contactPhone', label: t.staff.contact, emptyAsNull: true },
              {
                name: 'status',
                label: t.common.status,
                type: 'select',
                defaultValue: 'ACTIVE',
                options: ['ACTIVE', 'SUSPENDED', 'INACTIVE'].map((value) => ({
                  value,
                  label: value,
                })),
              },
              { name: 'notes', label: t.common.notes, type: 'textarea', emptyAsNull: true },
            ]}
          />
          <ActionForm
            endpoint="/api/v1/admin/transportation/staff/assignments"
            csrfToken={csrfToken}
            submitLabel={t.staff.assignVehicle}
            successMessage={t.staff.assignmentSaved}
            fields={[
              {
                name: 'staffId',
                label: t.staff.user,
                type: 'select',
                required: true,
                options: staffOptions,
              },
              {
                name: 'vehicleId',
                label: t.fleet.vehicleNumber,
                type: 'select',
                required: true,
                options: vehicleOptions,
              },
              { name: 'assignedFrom', label: t.staff.assignedFrom, type: 'date', required: true },
              { name: 'assignedTo', label: t.staff.assignedTo, type: 'date', emptyAsNull: true },
              { name: 'reason', label: t.common.reason, required: true },
            ]}
          />
        </div>
      ) : null}
    </Panel>
  );
}
