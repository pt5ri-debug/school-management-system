'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import type { Dictionary } from '@sms/i18n';
import type { TransportationPageOptions } from '@/lib/transportation/page-options';
import {
  ActionForm,
  Panel,
  PromptActionButton,
  Table,
  isoDate,
  labelName,
} from './transportation-admin';

type TripStudent = {
  id: string;
  status: string;
  student: { studentNumber: string; personProfile: { nameEn: string; nameAr: string | null } };
  pickupStop: { nameEn: string };
  dropoffStop: { nameEn: string };
};

type TripDetail = {
  id: string;
  status: string;
  serviceDate: string;
  route: { code: string; nameEn: string };
  vehicle: { vehicleNumber: string };
  students: TripStudent[];
};

function MovementButton({
  tripId,
  tripStudentId,
  eventType,
  label,
  csrfToken,
  tone,
  notesRequired,
  promptLabel,
}: {
  tripId: string;
  tripStudentId: string;
  eventType: string;
  label: string;
  csrfToken: string;
  tone: 'slate' | 'green' | 'red' | 'amber';
  notesRequired?: boolean;
  promptLabel: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const tones = {
    slate: 'bg-slate-800 text-white',
    green: 'bg-emerald-700 text-white',
    red: 'bg-rose-700 text-white',
    amber: 'bg-amber-700 text-white',
  };
  async function run() {
    let notes: string | null = null;
    if (notesRequired) {
      notes = window.prompt(promptLabel);
      if (!notes) return;
    }
    setError(null);
    try {
      const response = await fetch(`/api/v1/admin/transportation/trips/${tripId}/movements`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-csrf-token': csrfToken },
        body: JSON.stringify({ tripStudentId, eventType, ...(notes ? { notes } : {}) }),
      });
      const data = (await response.json().catch(() => ({}))) as { message?: string };
      if (!response.ok) throw new Error(data.message ?? 'Request failed');
      startTransition(() => router.refresh());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Request failed');
    }
  }
  return (
    <span className="inline-flex flex-col gap-1">
      <button
        type="button"
        onClick={run}
        disabled={pending}
        className={`rounded px-2 py-1 text-xs font-semibold ${tones[tone]} disabled:opacity-50`}
      >
        {pending ? '…' : label}
      </button>
      {error ? <span className="text-xs text-rose-700">{error}</span> : null}
    </span>
  );
}

export function TripsPanel({
  locale,
  t,
  options,
  csrfToken,
  canManage,
  canRecord,
}: {
  locale: 'en' | 'ar';
  t: Dictionary['admin']['transportation'];
  options: TransportationPageOptions;
  csrfToken: string;
  canManage: boolean;
  canRecord: boolean;
}) {
  const [selectedTripId, setSelectedTripId] = useState('');
  const [detail, setDetail] = useState<TripDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const routeOptions = options.routes.map((route) => ({
    value: route.id,
    label: `${route.code} — ${route.nameEn}`,
  }));
  const vehicleOptions = options.vehicles.map((vehicle) => ({
    value: vehicle.id,
    label: `${vehicle.vehicleNumber} — ${vehicle.registrationPlate}`,
  }));
  const drivers = options.staff.filter((staff) => staff.staffType === 'DRIVER');
  const supervisors = options.staff.filter((staff) => staff.staffType === 'SUPERVISOR');

  async function loadTrip(tripId: string) {
    setSelectedTripId(tripId);
    setDetail(null);
    setError(null);
    if (!tripId) return;
    setLoading(true);
    try {
      const response = await fetch(`/api/v1/admin/transportation/trips/${tripId}`);
      const data = (await response.json().catch(() => ({}))) as {
        trip?: TripDetail;
        message?: string;
      };
      if (!response.ok || !data.trip) throw new Error(data.message ?? 'Request failed');
      setDetail(data.trip);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Request failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Panel title={t.trips.title} subtitle={t.trips.subtitle}>
      <Table
        headers={[
          t.trips.serviceDate,
          t.trips.period,
          t.subscriptions.route,
          t.trips.vehicle,
          t.trips.driver,
          t.common.status,
          t.trips.students,
          t.common.actions,
        ]}
        rows={options.trips.map((trip) => [
          isoDate(trip.serviceDate),
          trip.servicePeriod,
          trip.route.code,
          trip.vehicle.vehicleNumber,
          trip.driver ? labelName(trip.driver.user, locale) : '—',
          trip.status,
          trip._count.students,
          <button
            key="view"
            type="button"
            className="text-xs font-semibold text-slate-700 underline"
            onClick={() => loadTrip(trip.id)}
          >
            {t.common.view}
          </button>,
        ])}
        empty={t.common.noRecords}
      />
      {canManage ? (
        <ActionForm
          endpoint="/api/v1/admin/transportation/trips"
          csrfToken={csrfToken}
          submitLabel={t.trips.createTrip}
          successMessage={t.trips.tripSaved}
          fields={[
            {
              name: 'routeId',
              label: t.subscriptions.route,
              type: 'select',
              required: true,
              options: routeOptions,
            },
            { name: 'serviceDate', label: t.trips.serviceDate, type: 'date', required: true },
            {
              name: 'servicePeriod',
              label: t.trips.period,
              type: 'select',
              required: true,
              defaultValue: 'MORNING',
              options: [
                { value: 'MORNING', label: 'MORNING' },
                { value: 'AFTERNOON', label: 'AFTERNOON' },
              ],
            },
            {
              name: 'vehicleId',
              label: t.trips.vehicle,
              type: 'select',
              options: vehicleOptions,
              emptyAsNull: true,
            },
            {
              name: 'driverId',
              label: t.trips.driver,
              type: 'select',
              required: true,
              options: drivers.map((staff) => ({
                value: staff.id,
                label: labelName(staff.user, locale),
              })),
            },
            {
              name: 'supervisorId',
              label: t.trips.supervisor,
              type: 'select',
              options: supervisors.map((staff) => ({
                value: staff.id,
                label: labelName(staff.user, locale),
              })),
              emptyAsNull: true,
            },
            {
              name: 'scheduledStart',
              label: t.trips.scheduledStart,
              type: 'time',
              emptyAsNull: true,
            },
            { name: 'scheduledEnd', label: t.trips.scheduledEnd, type: 'time', emptyAsNull: true },
            { name: 'notes', label: t.common.notes, type: 'textarea', emptyAsNull: true },
          ]}
        />
      ) : null}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <label className="text-sm">
          <span className="font-medium text-slate-700">{t.trips.tripDetails}</span>
          <select
            value={selectedTripId}
            onChange={(event) => void loadTrip(event.target.value)}
            className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2"
          >
            <option value="">—</option>
            {options.trips.map((trip) => (
              <option key={trip.id} value={trip.id}>
                {isoDate(trip.serviceDate)} · {trip.route.code} · {trip.servicePeriod}
              </option>
            ))}
          </select>
        </label>
        {loading ? <p className="text-sm text-slate-500">{t.common.loading}</p> : null}
        {error ? <p className="text-sm text-rose-700">{error}</p> : null}
        {detail ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-semibold">
                {detail.route.code} — {detail.route.nameEn}
              </span>
              <span>{isoDate(detail.serviceDate)}</span>
              <span>{detail.vehicle.vehicleNumber}</span>
              <span className="rounded bg-slate-100 px-2 py-0.5">{detail.status}</span>
              {canManage ? (
                <span className="flex flex-wrap gap-1">
                  <PromptActionButton
                    endpoint={`/api/v1/admin/transportation/trips/${detail.id}/actions`}
                    label={t.trips.ready}
                    csrfToken={csrfToken}
                    action="READY"
                    promptLabel={t.common.reason}
                  />
                  <PromptActionButton
                    endpoint={`/api/v1/admin/transportation/trips/${detail.id}/actions`}
                    label={t.trips.start}
                    csrfToken={csrfToken}
                    action="START"
                    promptLabel={t.common.reason}
                    tone="green"
                  />
                  <PromptActionButton
                    endpoint={`/api/v1/admin/transportation/trips/${detail.id}/actions`}
                    label={t.trips.complete}
                    csrfToken={csrfToken}
                    action="COMPLETE"
                    promptLabel={t.common.reason}
                    tone="green"
                  />
                  <PromptActionButton
                    endpoint={`/api/v1/admin/transportation/trips/${detail.id}/actions`}
                    label={t.trips.interrupt}
                    csrfToken={csrfToken}
                    action="INTERRUPT"
                    promptLabel={t.common.reason}
                    tone="amber"
                  />
                  <PromptActionButton
                    endpoint={`/api/v1/admin/transportation/trips/${detail.id}/actions`}
                    label={t.trips.cancel}
                    csrfToken={csrfToken}
                    action="CANCEL"
                    promptLabel={t.common.reason}
                    tone="red"
                  />
                </span>
              ) : null}
            </div>
            <Table
              headers={[
                t.subscriptions.student,
                t.subscriptions.pickup,
                t.subscriptions.dropoff,
                t.common.status,
                t.common.actions,
              ]}
              rows={detail.students.map((student) => [
                `${student.student.studentNumber} — ${labelName(student.student.personProfile, locale)}`,
                student.pickupStop.nameEn,
                student.dropoffStop.nameEn,
                student.status,
                canRecord ? (
                  <span key="movement" className="flex flex-wrap gap-1">
                    <MovementButton
                      tripId={detail.id}
                      tripStudentId={student.id}
                      eventType="BOARDED"
                      label={t.trips.board}
                      csrfToken={csrfToken}
                      tone="green"
                      promptLabel={t.common.notes}
                    />
                    <MovementButton
                      tripId={detail.id}
                      tripStudentId={student.id}
                      eventType="DROPPED_OFF"
                      label={t.trips.dropOff}
                      csrfToken={csrfToken}
                      tone="slate"
                      promptLabel={t.common.notes}
                    />
                    <MovementButton
                      tripId={detail.id}
                      tripStudentId={student.id}
                      eventType="NOT_BOARDED"
                      label={t.trips.notBoarded}
                      csrfToken={csrfToken}
                      tone="amber"
                      promptLabel={t.common.notes}
                    />
                    <MovementButton
                      tripId={detail.id}
                      tripStudentId={student.id}
                      eventType="ABSENT"
                      label={t.trips.absent}
                      csrfToken={csrfToken}
                      tone="red"
                      promptLabel={t.common.notes}
                    />
                    <MovementButton
                      tripId={detail.id}
                      tripStudentId={student.id}
                      eventType="EXCEPTION"
                      label={t.trips.exception}
                      csrfToken={csrfToken}
                      tone="amber"
                      notesRequired
                      promptLabel={t.common.notes}
                    />
                  </span>
                ) : null,
              ])}
              empty={t.trips.noStudents}
            />
          </div>
        ) : null}
      </div>
    </Panel>
  );
}
