'use client';

import { useState } from 'react';
import type { Dictionary } from '@sms/i18n';
import type { TransportationPageOptions } from '@/lib/transportation/page-options';
import { ActionForm, Panel, Table, isoDate, labelName } from './transportation-admin';

const VEHICLE_STATUSES = ['ACTIVE', 'INACTIVE', 'UNDER_MAINTENANCE', 'OUT_OF_SERVICE', 'RETIRED'];
const MAINTENANCE_TYPES = ['PREVENTIVE', 'REPAIR', 'INSPECTION'];
const MAINTENANCE_STATUSES = ['SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'];

function VehicleScopedForm({
  kind,
  t,
  options,
  csrfToken,
}: {
  kind: 'status' | 'documents';
  t: Dictionary['admin']['transportation'];
  options: TransportationPageOptions;
  csrfToken: string;
}) {
  const [vehicleId, setVehicleId] = useState(options.vehicles[0]?.id ?? '');
  const vehicleOptions = options.vehicles.map((vehicle) => ({
    value: vehicle.id,
    label: `${vehicle.vehicleNumber} — ${vehicle.registrationPlate}`,
  }));
  const endpoint =
    kind === 'status'
      ? `/api/v1/admin/transportation/vehicles/${vehicleId}/status`
      : `/api/v1/admin/transportation/vehicles/${vehicleId}/documents`;
  const fields =
    kind === 'status'
      ? [
          {
            name: 'status',
            label: t.common.status,
            type: 'select' as const,
            required: true,
            options: VEHICLE_STATUSES.map((value) => ({ value, label: value })),
          },
          { name: 'reason', label: t.fleet.statusReason, required: true },
        ]
      : [
          { name: 'attachmentId', label: t.fleet.attachmentId, required: true },
          { name: 'documentType', label: t.fleet.documentType, required: true },
          { name: 'expiresAt', label: t.fleet.expiresAt, type: 'date' as const, emptyAsNull: true },
          { name: 'notes', label: t.common.notes, type: 'textarea' as const, emptyAsNull: true },
        ];
  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
      <label className="text-sm">
        <span className="font-medium text-slate-700">{t.fleet.vehicleNumber}</span>
        <select
          value={vehicleId}
          onChange={(event) => setVehicleId(event.target.value)}
          className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2"
        >
          {vehicleOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <ActionForm
        key={`${kind}-${vehicleId}`}
        endpoint={endpoint}
        csrfToken={csrfToken}
        submitLabel={kind === 'status' ? t.fleet.changeStatus : t.fleet.documents}
        successMessage={kind === 'status' ? t.common.updated : t.fleet.documentSaved}
        fields={fields}
      />
    </div>
  );
}

export function FleetPanel({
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
  const vehicleOptions = options.vehicles.map((vehicle) => ({
    value: vehicle.id,
    label: `${vehicle.vehicleNumber} — ${vehicle.registrationPlate}`,
  }));
  return (
    <Panel title={t.fleet.title} subtitle={t.fleet.subtitle}>
      <Table
        headers={[
          t.fleet.vehicleNumber,
          t.fleet.plate,
          t.fleet.vehicleType,
          t.fleet.capacity,
          t.common.status,
          t.fleet.registrationExpiry,
          t.fleet.insuranceExpiry,
          t.fleet.inspectionExpiry,
        ]}
        rows={options.vehicles.map((vehicle) => [
          vehicle.vehicleNumber,
          vehicle.registrationPlate,
          vehicle.vehicleType,
          vehicle.passengerCapacity,
          vehicle.status,
          isoDate(vehicle.registrationExpiry) || '—',
          isoDate(vehicle.insuranceExpiry) || '—',
          isoDate(vehicle.inspectionExpiry) || '—',
        ])}
        empty={t.common.noRecords}
      />
      {canManage ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <ActionForm
            endpoint="/api/v1/admin/transportation/vehicles"
            csrfToken={csrfToken}
            submitLabel={t.fleet.addVehicle}
            successMessage={t.fleet.vehicleSaved}
            fields={[
              {
                name: 'branchId',
                label: t.common.branch,
                type: 'select',
                required: true,
                options: branchOptions,
              },
              { name: 'vehicleNumber', label: t.fleet.vehicleNumber, required: true },
              { name: 'registrationPlate', label: t.fleet.plate, required: true },
              { name: 'vehicleType', label: t.fleet.vehicleType, required: true },
              { name: 'manufacturer', label: t.fleet.manufacturer, emptyAsNull: true },
              { name: 'model', label: t.fleet.model, emptyAsNull: true },
              { name: 'modelYear', label: t.fleet.modelYear, type: 'number', emptyAsNull: true },
              {
                name: 'passengerCapacity',
                label: t.fleet.capacity,
                type: 'number',
                required: true,
                defaultValue: 30,
              },
              {
                name: 'status',
                label: t.common.status,
                type: 'select',
                defaultValue: 'ACTIVE',
                options: VEHICLE_STATUSES.map((value) => ({ value, label: value })),
              },
              {
                name: 'registrationExpiry',
                label: t.fleet.registrationExpiry,
                type: 'date',
                emptyAsNull: true,
              },
              {
                name: 'insuranceExpiry',
                label: t.fleet.insuranceExpiry,
                type: 'date',
                emptyAsNull: true,
              },
              {
                name: 'inspectionExpiry',
                label: t.fleet.inspectionExpiry,
                type: 'date',
                emptyAsNull: true,
              },
              { name: 'notes', label: t.common.notes, type: 'textarea', emptyAsNull: true },
            ]}
          />
          <VehicleScopedForm kind="status" t={t} options={options} csrfToken={csrfToken} />
        </div>
      ) : null}
      {canManage ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <VehicleScopedForm kind="documents" t={t} options={options} csrfToken={csrfToken} />
          <ActionForm
            endpoint="/api/v1/admin/transportation/maintenance"
            csrfToken={csrfToken}
            submitLabel={t.fleet.addMaintenance}
            successMessage={t.fleet.maintenanceSaved}
            fields={[
              {
                name: 'branchId',
                label: t.common.branch,
                type: 'select',
                required: true,
                options: branchOptions,
              },
              {
                name: 'vehicleId',
                label: t.fleet.vehicleNumber,
                type: 'select',
                required: true,
                options: vehicleOptions,
              },
              {
                name: 'maintenanceType',
                label: t.fleet.maintenanceType,
                type: 'select',
                required: true,
                options: MAINTENANCE_TYPES.map((value) => ({ value, label: value })),
              },
              {
                name: 'status',
                label: t.common.status,
                type: 'select',
                defaultValue: 'COMPLETED',
                options: MAINTENANCE_STATUSES.map((value) => ({ value, label: value })),
              },
              {
                name: 'maintenanceDate',
                label: t.fleet.maintenanceDate,
                type: 'date',
                required: true,
              },
              { name: 'mileage', label: t.fleet.mileage, type: 'number', emptyAsNull: true },
              { name: 'costMinor', label: t.fleet.costMinor, type: 'number', emptyAsNull: true },
              {
                name: 'currencyCode',
                label: t.fleet.costMinor,
                type: 'select',
                options: options.currencies.map((currency) => ({
                  value: currency.currencyCode,
                  label: currency.currencyCode,
                })),
                emptyAsNull: true,
              },
              { name: 'serviceProvider', label: t.fleet.provider, emptyAsNull: true },
              {
                name: 'nextMaintenanceDate',
                label: t.fleet.nextMaintenance,
                type: 'date',
                emptyAsNull: true,
              },
              {
                name: 'unavailableFrom',
                label: t.fleet.unavailableFrom,
                type: 'date',
                emptyAsNull: true,
              },
              {
                name: 'unavailableTo',
                label: t.fleet.unavailableTo,
                type: 'date',
                emptyAsNull: true,
              },
              { name: 'notes', label: t.common.notes, type: 'textarea', emptyAsNull: true },
            ]}
          />
        </div>
      ) : null}
      <div>
        <h3 className="mb-2 text-sm font-semibold text-slate-800">{t.fleet.maintenance}</h3>
        <Table
          headers={[
            t.fleet.vehicleNumber,
            t.fleet.maintenanceType,
            t.common.status,
            t.fleet.maintenanceDate,
            t.fleet.costMinor,
            t.fleet.provider,
            t.fleet.nextMaintenance,
          ]}
          rows={options.maintenance.map((row) => [
            row.vehicle.vehicleNumber,
            row.maintenanceType,
            row.status,
            isoDate(row.maintenanceDate),
            row.costMinor === null ? '—' : `${row.costMinor} ${row.currencyCode ?? ''}`,
            row.serviceProvider ?? '—',
            isoDate(row.nextMaintenanceDate) || '—',
          ])}
          empty={t.common.noRecords}
        />
      </div>
    </Panel>
  );
}
