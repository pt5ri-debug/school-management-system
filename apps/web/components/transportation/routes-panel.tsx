'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import type { Dictionary } from '@sms/i18n';
import type { TransportationPageOptions } from '@/lib/transportation/page-options';
import { ActionForm, Panel, Table, labelName } from './transportation-admin';

type StopDraft = {
  sequence: number;
  nameEn: string;
  nameAr: string;
  addressEn: string;
  addressAr: string;
  expectedTime: string;
};

export function RoutesPanel({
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
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [selectedRouteId, setSelectedRouteId] = useState(options.routes[0]?.id ?? '');
  const selectedRoute = options.routes.find((route) => route.id === selectedRouteId);
  const [stops, setStops] = useState<StopDraft[]>(
    selectedRoute?.stops.map((stop) => ({
      sequence: stop.sequence,
      nameEn: stop.nameEn,
      nameAr: stop.nameAr,
      addressEn: stop.addressEn ?? '',
      addressAr: stop.addressAr ?? '',
      expectedTime: stop.expectedTime,
    })) ?? [],
  );
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [draft, setDraft] = useState<StopDraft>({
    sequence: 1,
    nameEn: '',
    nameAr: '',
    addressEn: '',
    addressAr: '',
    expectedTime: '06:30',
  });
  const branchOptions = options.branches.map((branch) => ({
    value: branch.id,
    label: labelName(branch, locale),
  }));
  const yearOptions = options.years.map((year) => ({ value: year.id, label: year.name }));
  const vehicleOptions = options.vehicles.map((vehicle) => ({
    value: vehicle.id,
    label: `${vehicle.vehicleNumber} — ${vehicle.registrationPlate}`,
  }));
  const drivers = options.staff.filter((staff) => staff.staffType === 'DRIVER');
  const supervisors = options.staff.filter((staff) => staff.staffType === 'SUPERVISOR');

  function selectRoute(routeId: string) {
    setSelectedRouteId(routeId);
    const route = options.routes.find((row) => row.id === routeId);
    setStops(
      route?.stops.map((stop) => ({
        sequence: stop.sequence,
        nameEn: stop.nameEn,
        nameAr: stop.nameAr,
        addressEn: stop.addressEn ?? '',
        addressAr: stop.addressAr ?? '',
        expectedTime: stop.expectedTime,
      })) ?? [],
    );
    setError(null);
    setMessage(null);
  }

  async function saveStops() {
    if (!selectedRouteId) return;
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(`/api/v1/admin/transportation/routes/${selectedRouteId}/stops`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json', 'x-csrf-token': csrfToken },
        body: JSON.stringify({ stops }),
      });
      const data = (await response.json().catch(() => ({}))) as { message?: string };
      if (!response.ok) throw new Error(data.message ?? 'Request failed');
      setMessage(t.routes.stopsSaved);
      startTransition(() => router.refresh());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Request failed');
    }
  }

  return (
    <Panel title={t.routes.title} subtitle={t.routes.subtitle}>
      <Table
        headers={[
          t.routes.routeCode,
          t.common.nameEn,
          t.common.nameAr,
          t.routes.direction,
          t.routes.operatingDays,
          t.routes.defaultVehicle,
          t.routes.stops,
          t.common.status,
        ]}
        rows={options.routes.map((route) => [
          route.code,
          route.nameEn,
          route.nameAr,
          route.direction,
          route.operatingDays,
          route.defaultVehicle?.vehicleNumber ?? '—',
          route.stops.length,
          route.status,
        ])}
        empty={t.common.noRecords}
      />
      {canManage ? (
        <>
          <ActionForm
            endpoint="/api/v1/admin/transportation/routes"
            csrfToken={csrfToken}
            submitLabel={t.routes.addRoute}
            successMessage={t.routes.routeSaved}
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
              { name: 'code', label: t.routes.routeCode, required: true },
              { name: 'nameEn', label: t.common.nameEn, required: true },
              { name: 'nameAr', label: t.common.nameAr, required: true },
              {
                name: 'direction',
                label: t.routes.direction,
                type: 'select',
                required: true,
                defaultValue: 'BOTH',
                options: ['MORNING', 'AFTERNOON', 'BOTH'].map((value) => ({ value, label: value })),
              },
              {
                name: 'operatingDays',
                label: t.routes.operatingDays,
                required: true,
                defaultValue: '0,1,2,3,4',
                help: t.routes.operatingDaysHint,
              },
              {
                name: 'defaultVehicleId',
                label: t.routes.defaultVehicle,
                type: 'select',
                options: vehicleOptions,
                emptyAsNull: true,
              },
              {
                name: 'defaultDriverId',
                label: t.routes.defaultDriver,
                type: 'select',
                options: drivers.map((staff) => ({
                  value: staff.id,
                  label: labelName(staff.user, locale),
                })),
                emptyAsNull: true,
              },
              {
                name: 'defaultSupervisorId',
                label: t.routes.defaultSupervisor,
                type: 'select',
                options: supervisors.map((staff) => ({
                  value: staff.id,
                  label: labelName(staff.user, locale),
                })),
                emptyAsNull: true,
              },
              { name: 'notes', label: t.common.notes, type: 'textarea', emptyAsNull: true },
            ]}
          />
          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-sm">
                <span className="font-medium text-slate-700">{t.routes.stops}</span>
                <select
                  value={selectedRouteId}
                  onChange={(event) => selectRoute(event.target.value)}
                  className="mt-1 block rounded-md border border-slate-300 px-3 py-2"
                >
                  {options.routes.map((route) => (
                    <option key={route.id} value={route.id}>
                      {route.code} — {route.nameEn}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <Table
              headers={[
                t.routes.sequence,
                t.routes.stopNameEn,
                t.routes.stopNameAr,
                t.routes.expectedTime,
                t.common.actions,
              ]}
              rows={stops.map((stop, index) => [
                stop.sequence,
                stop.nameEn,
                stop.nameAr,
                stop.expectedTime,
                <button
                  key="remove"
                  type="button"
                  className="text-xs font-semibold text-rose-700"
                  onClick={() => setStops(stops.filter((_, stopIndex) => stopIndex !== index))}
                >
                  {t.common.cancel}
                </button>,
              ])}
              empty={t.routes.noStops}
            />
            <div className="grid gap-2 md:grid-cols-3">
              <input
                className="rounded-md border px-3 py-2 text-sm"
                placeholder={t.routes.sequence}
                type="number"
                value={draft.sequence}
                onChange={(event) => setDraft({ ...draft, sequence: Number(event.target.value) })}
              />
              <input
                className="rounded-md border px-3 py-2 text-sm"
                placeholder={t.routes.stopNameEn}
                value={draft.nameEn}
                onChange={(event) => setDraft({ ...draft, nameEn: event.target.value })}
              />
              <input
                className="rounded-md border px-3 py-2 text-sm"
                placeholder={t.routes.stopNameAr}
                value={draft.nameAr}
                onChange={(event) => setDraft({ ...draft, nameAr: event.target.value })}
              />
              <input
                className="rounded-md border px-3 py-2 text-sm"
                placeholder={t.routes.addressEn}
                value={draft.addressEn}
                onChange={(event) => setDraft({ ...draft, addressEn: event.target.value })}
              />
              <input
                className="rounded-md border px-3 py-2 text-sm"
                placeholder={t.routes.addressAr}
                value={draft.addressAr}
                onChange={(event) => setDraft({ ...draft, addressAr: event.target.value })}
              />
              <input
                className="rounded-md border px-3 py-2 text-sm"
                type="time"
                value={draft.expectedTime}
                onChange={(event) => setDraft({ ...draft, expectedTime: event.target.value })}
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                className="rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold"
                onClick={() => {
                  if (!draft.nameEn || !draft.nameAr || !draft.expectedTime) return;
                  setStops([...stops, draft]);
                  setDraft({
                    ...draft,
                    sequence: draft.sequence + 1,
                    nameEn: '',
                    nameAr: '',
                    addressEn: '',
                    addressAr: '',
                  });
                }}
              >
                {t.routes.addStop}
              </button>
              <button
                type="button"
                disabled={pending}
                className="rounded-md bg-slate-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                onClick={saveStops}
              >
                {pending ? '…' : t.routes.saveStops}
              </button>
            </div>
            {error ? <p className="text-sm text-rose-700">{error}</p> : null}
            {message ? <p className="text-sm text-emerald-700">{message}</p> : null}
          </div>
        </>
      ) : null}
    </Panel>
  );
}
