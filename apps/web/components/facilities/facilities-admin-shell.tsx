'use client';

import { useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { Dictionary } from '@sms/i18n';
import {
  COMPONENT_TYPES,
  COST_STATUSES,
  COST_TYPES,
  FACILITY_STATUSES,
  FACILITY_TYPES,
  PREVENTIVE_FREQUENCIES,
} from '@/lib/facilities/constants';

type Locale = 'en' | 'ar';
type Row = Record<string, unknown>;
type Option = {
  id: string;
  code?: string;
  branchId?: string;
  nameEn?: string;
  nameAr?: string | null;
  employeeNumber?: string;
  assetNumber?: string;
  defaultUnitCostMinor?: number;
};

export type FacilitiesOptions = {
  branches: Option[];
  warehouses: Option[];
  classrooms: Option[];
  types: Option[];
  categories: Option[];
  priorities: Option[];
  teams: Option[];
  employees: Option[];
  facilities: Option[];
  assets: Option[];
  items: Option[];
  suppliers: Option[];
  departments: Option[];
  workOrders: Option[];
};

export type FacilitiesPermissions = {
  dashboardView: boolean;
  facilitiesView: boolean;
  facilitiesManage: boolean;
  restrictionView: boolean;
  restrictionRecord: boolean;
  restrictionClear: boolean;
  availabilityManage: boolean;
  requestView: boolean;
  requestCreate: boolean;
  requestReview: boolean;
  requestApprove: boolean;
  workOrderView: boolean;
  workOrderManage: boolean;
  workOrderAssign: boolean;
  workOrderComplete: boolean;
  workOrderVerify: boolean;
  workOrderClose: boolean;
  workOrderReopen: boolean;
  preventiveManage: boolean;
  inspectionView: boolean;
  inspectionPerform: boolean;
  materialsRequest: boolean;
  contractorManage: boolean;
  contractManage: boolean;
  costView: boolean;
  costManage: boolean;
  teamManage: boolean;
  reportView: boolean;
  reportExport: boolean;
  settingsManage: boolean;
  attachmentView: boolean;
};

const BASE = '/api/v1/admin/facilities';

function label(row: Option | undefined, locale: Locale): string {
  if (!row) return '';
  return locale === 'ar' ? (row.nameAr ?? row.nameEn ?? '') : (row.nameEn ?? row.nameAr ?? '');
}

function text(value: unknown): string {
  return value === null || value === undefined ? '' : String(value);
}

function date(value: unknown): string {
  if (!value) return '';
  return new Date(String(value)).toISOString().slice(0, 10);
}

function money(value: unknown): string {
  return typeof value === 'number' ? value.toLocaleString() : text(value);
}

function byBranch<T extends Option>(rows: T[], branchId: string): T[] {
  return rows.filter((row) => !row.branchId || row.branchId === branchId);
}

function Field({
  label: fieldLabel,
  children,
  required,
}: {
  label: string;
  children: ReactNode;
  required?: boolean;
}) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-ink/80">
        {fieldLabel}
        {required ? <span className="text-rose-600"> *</span> : null}
      </span>
      {children}
    </label>
  );
}

const inputClass = 'w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm text-ink';
const buttonClass =
  'rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-white disabled:opacity-50';
const secondaryButtonClass =
  'rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm font-medium text-ink disabled:opacity-50';

function cellText(cell: ReactNode): string {
  return typeof cell === 'string' || typeof cell === 'number' ? String(cell) : '';
}

function Table({
  headers,
  rows,
  searchPlaceholder = 'Search / بحث',
  noRecords = '—',
}: {
  headers: string[];
  rows: Array<Array<ReactNode>>;
  searchPlaceholder?: string;
  noRecords?: string;
}) {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<{ column: number; direction: 'asc' | 'desc' } | null>(null);
  const normalized = query.trim().toLowerCase();
  const filtered = normalized
    ? rows.filter((row) => row.map(cellText).join(' ').toLowerCase().includes(normalized))
    : rows;
  const ordered = sort
    ? [...filtered].sort(
        (left, right) =>
          cellText(left[sort.column] ?? null).localeCompare(
            cellText(right[sort.column] ?? null),
            undefined,
            { numeric: true },
          ) * (sort.direction === 'asc' ? 1 : -1),
      )
    : filtered;
  const pageCount = Math.max(1, Math.ceil(ordered.length / 10));
  const currentPage = Math.min(page, pageCount);
  const pageRows = ordered.slice((currentPage - 1) * 10, currentPage * 10);
  if (rows.length === 0) return <p className="text-sm text-ink/60">{noRecords}</p>;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <input
          className="w-full max-w-xs rounded-lg border border-ink/15 bg-white px-3 py-1.5 text-sm"
          placeholder={searchPlaceholder}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setPage(1);
          }}
        />
        <p className="text-xs text-ink/50">
          {ordered.length === 0 ? 0 : (currentPage - 1) * 10 + 1}–
          {Math.min(currentPage * 10, ordered.length)} / {ordered.length}
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-ink/10 text-xs uppercase tracking-wide text-ink/50">
            <tr>
              {headers.map((header, column) => (
                <th key={header} className="px-2 py-2">
                  <button
                    type="button"
                    className="inline-flex items-center gap-1"
                    onClick={() =>
                      setSort((previous) =>
                        previous?.column === column
                          ? { column, direction: previous.direction === 'asc' ? 'desc' : 'asc' }
                          : { column, direction: 'asc' },
                      )
                    }
                  >
                    {header}
                    <span aria-hidden>
                      {sort?.column === column ? (sort.direction === 'asc' ? '↑' : '↓') : '↕'}
                    </span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/5">
            {pageRows.map((row, index) => (
              <tr key={index}>
                {row.map((cell, cellIndex) => (
                  <td key={cellIndex} className="px-2 py-2 align-top">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {ordered.length === 0 ? <p className="text-sm text-ink/60">{noRecords}</p> : null}
      {pageCount > 1 ? (
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            className={secondaryButtonClass}
            disabled={currentPage === 1}
            onClick={() => setPage((value) => Math.max(1, value - 1))}
          >
            ←
          </button>
          <span className="text-xs text-ink/60">
            {currentPage} / {pageCount}
          </span>
          <button
            type="button"
            className={secondaryButtonClass}
            disabled={currentPage === pageCount}
            onClick={() => setPage((value) => Math.min(pageCount, value + 1))}
          >
            →
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function FacilitiesAdminShell({
  locale,
  dictionary,
  options,
  csrfToken,
  permissions,
  initialTab,
  dashboard,
}: {
  locale: Locale;
  dictionary: Dictionary;
  options: FacilitiesOptions;
  csrfToken: string;
  permissions: FacilitiesPermissions;
  initialTab: string;
  dashboard?: Record<string, unknown>;
}) {
  const t = dictionary.admin.facilities;
  const [tab, setTab] = useState(initialTab);
  const [branchId, setBranchId] = useState(options.branches[0]?.id ?? '');
  const [data, setData] = useState<Record<string, unknown>>(dashboard ?? {});
  const [rows, setRows] = useState<Row[]>([]);
  const [selectedFacility, setSelectedFacility] = useState<Row | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<Row | null>(null);
  const [selectedInspection, setSelectedInspection] = useState<Row | null>(null);
  const [report, setReport] = useState<{
    title: string;
    columns: Array<{ key: string; label: string }>;
    rows: Row[];
  } | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const statusLabel = (status: unknown): string => {
    const key = text(status);
    return (t.statuses as Record<string, string>)[key] ?? key;
  };

  const fetchJson = useCallback(
    async (path: string) => {
      const response = await fetch(path, { headers: { Accept: 'application/json' } });
      const payload = (await response.json()) as Record<string, unknown>;
      if (!response.ok) throw new Error(text(payload.message) || t.common.error);
      return payload;
    },
    [t.common.error],
  );

  const load = useCallback(async () => {
    setError('');
    try {
      const suffix = branchId ? `?branchId=${encodeURIComponent(branchId)}` : '';
      if (tab === 'overview') {
        const payload = await fetchJson(`${BASE}/overview${suffix}`);
        setData(payload);
        setRows([]);
      } else if (tab === 'facilities' || tab === 'components') {
        const payload = await fetchJson(`${BASE}/facilities${suffix}`);
        setRows((payload.facilities as Row[]) ?? []);
      } else if (tab === 'availability') {
        const payload = await fetchJson(`${BASE}/availability${suffix}`);
        setRows(payload as unknown as Row[]);
      } else if (tab === 'requests') {
        const payload = await fetchJson(`${BASE}/requests${suffix}`);
        setRows((payload.requests as Row[]) ?? []);
      } else if (tab === 'workOrders') {
        const payload = await fetchJson(`${BASE}/work-orders${suffix}`);
        setRows((payload.workOrders as Row[]) ?? []);
      } else if (tab === 'preventive') {
        const payload = await fetchJson(`${BASE}/preventive-plans${suffix}`);
        setRows((payload.plans as Row[]) ?? []);
      } else if (tab === 'inspections') {
        const payload = await fetchJson(`${BASE}/inspections${suffix}`);
        setRows((payload.inspections as Row[]) ?? []);
      } else if (tab === 'teams') {
        const payload = await fetchJson(`${BASE}/teams${suffix}`);
        setRows((payload.teams as Row[]) ?? []);
      } else if (tab === 'warranties' || tab === 'contractors') {
        const payload = await fetchJson(`${BASE}/contracts${suffix}`);
        setRows((payload.contracts as Row[]) ?? []);
      } else if (tab === 'settings') {
        const payload = await fetchJson(`${BASE}/facility-types`);
        setRows((payload.types as Row[]) ?? []);
        if (branchId) {
          const settings = await fetchJson(`${BASE}/settings${suffix}`);
          setData(settings);
        }
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : t.common.error);
    }
  }, [branchId, fetchJson, t.common.error, tab]);

  useEffect(() => {
    void load();
  }, [load]);

  const post = async (path: string, body: Record<string, unknown>, reset?: HTMLFormElement) => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch(`${BASE}${path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'x-csrf-token': csrfToken,
        },
        body: JSON.stringify(body),
      });
      const payload = (await response.json()) as Record<string, unknown>;
      if (!response.ok) throw new Error(text(payload.message) || t.common.error);
      reset?.reset();
      setMessage(t.common.saved);
      await load();
      return payload;
    } catch (postError) {
      setError(postError instanceof Error ? postError.message : t.common.error);
      return null;
    } finally {
      setBusy(false);
    }
  };

  const loadFacility = async (id: string) => {
    try {
      setSelectedFacility((await fetchJson(`${BASE}/facilities/${id}`)) as Row);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : t.common.error);
    }
  };

  const loadOrder = async (id: string) => {
    try {
      setSelectedOrder((await fetchJson(`${BASE}/work-orders/${id}`)) as Row);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : t.common.error);
    }
  };

  const formValue = (form: FormData, key: string): string => text(form.get(key));
  const nullable = (value: string): string | null => (value ? value : null);

  const tabs: Array<[string, string]> = [
    ['overview', t.tabs.overview],
    ['facilities', t.tabs.facilities],
    ['components', t.tabs.components],
    ['availability', t.tabs.availability],
    ['requests', t.tabs.requests],
    ['workOrders', t.tabs.workOrders],
    ['preventive', t.tabs.preventive],
    ['inspections', t.tabs.inspections],
    ['teams', t.tabs.teams],
    ['contractors', t.tabs.contractors],
    ['warranties', t.tabs.warranties],
    ['reports', t.tabs.reports],
    ['settings', t.tabs.settings],
  ];
  const counters = (data.counters as Record<string, unknown> | undefined) ?? {};

  const facilityRows = byBranch(options.facilities, branchId);
  const employeeRows = byBranch(options.employees, branchId);
  const teamRows = byBranch(options.teams, branchId);
  const warehouseRows = byBranch(options.warehouses, branchId);
  const supplierRows = byBranch(options.suppliers, branchId);
  const departmentRows = byBranch(options.departments, branchId);
  const classroomRows = byBranch(options.classrooms, branchId);
  const assetRows = byBranch(options.assets, branchId);
  const workOrderRows = byBranch(options.workOrders, branchId);

  return (
    <section className="space-y-6">
      <div className="rounded-2xl border border-ink/10 bg-white p-5 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
          {t.nav.overview}
        </p>
        <h2 className="mt-2 text-2xl font-semibold text-ink">{t.title}</h2>
        <p className="mt-1 text-sm text-ink/70">{t.subtitle}</p>
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <Field label={t.common.branch}>
            <select
              className={inputClass}
              value={branchId}
              onChange={(event) => {
                setBranchId(event.target.value);
                setSelectedFacility(null);
                setSelectedOrder(null);
                setSelectedInspection(null);
              }}
            >
              {options.branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {label(branch, locale)}
                </option>
              ))}
            </select>
          </Field>
          <button type="button" className={secondaryButtonClass} onClick={() => void load()}>
            {t.common.refresh}
          </button>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {tabs.map(([key, title]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={
                tab === key
                  ? 'rounded-full bg-accent px-3 py-1.5 text-xs font-semibold text-white'
                  : 'rounded-full border border-ink/15 bg-white px-3 py-1.5 text-xs font-medium text-ink'
              }
            >
              {title}
            </button>
          ))}
        </div>
        {message ? <p className="mt-3 text-sm text-emerald-700">{message}</p> : null}
        {error ? <p className="mt-3 text-sm text-rose-700">{error}</p> : null}
      </div>

      {tab === 'overview' ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ['openRequests', counters.openRequests],
              ['emergencyRequests', counters.emergencyRequests],
              ['highRequests', counters.highRequests],
              ['inProgressWorkOrders', counters.inProgressWorkOrders],
              ['overdueWorkOrders', counters.overdueWorkOrders],
              ['preventiveDue', counters.preventiveDue],
              ['overduePreventive', counters.overduePreventive],
              ['underMaintenance', counters.underMaintenance],
              ['unavailable', counters.unavailable],
              ['pendingVerification', counters.pendingVerification],
              ['activeRestrictions', counters.activeRestrictions],
              ['contractorPending', counters.contractorPending],
            ].map(([key, value]) => (
              <div key={String(key)} className="rounded-xl border border-ink/10 bg-white p-4">
                <p className="text-xs text-ink/60">
                  {t.dashboard[String(key) as keyof typeof t.dashboard]}
                </p>
                <p className="mt-2 text-2xl font-semibold text-ink">{money(value)}</p>
              </div>
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-ink/10 bg-white p-4">
              <h3 className="font-semibold text-ink">{t.dashboard.recentRequests}</h3>
              <div className="mt-2">
                <Table
                  headers={[
                    t.common.request,
                    t.common.facility,
                    t.common.priority,
                    t.common.status,
                  ]}
                  rows={(((data.recentRequests as Row[]) ?? []) as Row[]).map((row) => [
                    text(row.requestNumber),
                    text((row.facility as Row | undefined)?.code),
                    text((row.priority as Row | undefined)?.nameEn),
                    statusLabel(row.status),
                  ])}
                />
              </div>
            </div>
            <div className="rounded-xl border border-ink/10 bg-white p-4">
              <h3 className="font-semibold text-ink">{t.dashboard.recentWorkOrders}</h3>
              <div className="mt-2">
                <Table
                  headers={[
                    t.common.workOrder,
                    t.common.facility,
                    t.common.technician,
                    t.common.status,
                  ]}
                  rows={(((data.recentWorkOrders as Row[]) ?? []) as Row[]).map((row) => [
                    text(row.workOrderNumber),
                    text((row.facility as Row | undefined)?.code),
                    text((row.assignedEmployee as Row | undefined)?.nameEn),
                    statusLabel(row.status),
                  ])}
                />
              </div>
            </div>
          </div>
          <div className="rounded-xl border border-ink/10 bg-white p-4 text-sm text-ink/70">
            <p>
              {t.dashboard.estimatedCost}: <strong>{money(counters.estimatedCostMinor)}</strong>
            </p>
            <p className="mt-1">
              {t.dashboard.actualCost}: <strong>{money(counters.actualCostMinor)}</strong>
            </p>
          </div>
        </div>
      ) : null}

      {tab === 'facilities' ? (
        <div className="space-y-4">
          {permissions.facilitiesManage ? (
            <form
              className="grid gap-3 rounded-xl border border-ink/10 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4"
              onSubmit={(event) => {
                event.preventDefault();
                const fd = new FormData(event.currentTarget);
                void post(
                  '/facilities',
                  {
                    branchId,
                    code: formValue(fd, 'code').toUpperCase(),
                    nameEn: formValue(fd, 'nameEn'),
                    nameAr: formValue(fd, 'nameAr'),
                    facilityTypeId: formValue(fd, 'facilityTypeId'),
                    parentId: nullable(formValue(fd, 'parentId')),
                    classroomId: nullable(formValue(fd, 'classroomId')),
                    building: nullable(formValue(fd, 'building')),
                    floor: nullable(formValue(fd, 'floor')),
                    roomNumber: nullable(formValue(fd, 'roomNumber')),
                    capacity: formValue(fd, 'capacity') ? Number(formValue(fd, 'capacity')) : null,
                    status: formValue(fd, 'status'),
                    departmentId: nullable(formValue(fd, 'departmentId')),
                    responsibleEmployeeId: nullable(formValue(fd, 'responsibleEmployeeId')),
                    description: nullable(formValue(fd, 'description')),
                  },
                  event.currentTarget,
                );
              }}
            >
              <h3 className="sm:col-span-2 lg:col-span-4 font-semibold text-ink">
                {t.facilities.create}
              </h3>
              <Field label={t.common.code} required>
                <input name="code" className={inputClass} required />
              </Field>
              <Field label={t.common.nameEn} required>
                <input name="nameEn" className={inputClass} required />
              </Field>
              <Field label={t.common.nameAr} required>
                <input name="nameAr" className={inputClass} required />
              </Field>
              <Field label={t.facilities.facilityType} required>
                <select name="facilityTypeId" className={inputClass} required>
                  {options.types.map((type) => (
                    <option key={type.id} value={type.id}>
                      {label(type, locale)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t.common.building}>
                <input name="building" className={inputClass} />
              </Field>
              <Field label={t.common.floor}>
                <input name="floor" className={inputClass} />
              </Field>
              <Field label={t.common.room}>
                <input name="roomNumber" className={inputClass} />
              </Field>
              <Field label={t.common.capacity}>
                <input name="capacity" type="number" min="0" className={inputClass} />
              </Field>
              <Field label={t.facilities.parent}>
                <select name="parentId" className={inputClass} defaultValue="">
                  <option value="">—</option>
                  {facilityRows.map((facility) => (
                    <option key={facility.id} value={facility.id}>
                      {facility.code} — {label(facility, locale)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t.facilities.classroom}>
                <select name="classroomId" className={inputClass} defaultValue="">
                  <option value="">—</option>
                  {classroomRows.map((classroom) => (
                    <option key={classroom.id} value={classroom.id}>
                      {classroom.code} — {label(classroom, locale)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t.common.department}>
                <select name="departmentId" className={inputClass} defaultValue="">
                  <option value="">—</option>
                  {departmentRows.map((department) => (
                    <option key={department.id} value={department.id}>
                      {label(department, locale)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t.common.responsible}>
                <select name="responsibleEmployeeId" className={inputClass} defaultValue="">
                  <option value="">—</option>
                  {employeeRows.map((employee) => (
                    <option key={employee.id} value={employee.id}>
                      {employee.employeeNumber} — {label(employee, locale)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t.common.status}>
                <select name="status" className={inputClass} defaultValue="AVAILABLE">
                  {FACILITY_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {statusLabel(status)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t.common.description}>
                <input name="description" className={inputClass} />
              </Field>
              <div className="sm:col-span-2 lg:col-span-4">
                <button type="submit" className={buttonClass} disabled={busy}>
                  {t.common.create}
                </button>
              </div>
            </form>
          ) : null}
          <div className="rounded-xl border border-ink/10 bg-white p-4">
            <Table
              headers={[
                t.common.code,
                t.common.nameEn,
                t.common.type,
                t.common.status,
                t.common.actions,
              ]}
              rows={rows.map((row) => [
                text(row.code),
                label(row as unknown as Option, locale),
                text((row.facilityType as Row | undefined)?.nameEn),
                statusLabel(row.status),
                <button
                  key="view"
                  type="button"
                  className={secondaryButtonClass}
                  onClick={() => void loadFacility(text(row.id))}
                >
                  {t.common.view}
                </button>,
              ])}
            />
          </div>
          {selectedFacility ? (
            <div className="space-y-4 rounded-xl border border-ink/10 bg-white p-4">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-lg font-semibold text-ink">
                  {text(selectedFacility.code)} —{' '}
                  {label(selectedFacility as unknown as Option, locale)}
                </h3>
                <button
                  type="button"
                  className={secondaryButtonClass}
                  onClick={() => setSelectedFacility(null)}
                >
                  {t.common.cancel}
                </button>
              </div>
              <h4 className="font-semibold text-ink">{t.facilities.components}</h4>
              <Table
                headers={[t.common.code, t.common.nameEn, t.common.type, t.common.status]}
                rows={(((selectedFacility.components as Row[]) ?? []) as Row[]).map((component) => [
                  text(component.code),
                  text(component.nameEn),
                  text(component.componentType),
                  text(component.status),
                ])}
              />
              <h4 className="font-semibold text-ink">{t.facilities.restrictions}</h4>
              <Table
                headers={[
                  t.common.type,
                  t.common.status,
                  t.common.reason,
                  t.common.date,
                  t.common.actions,
                ]}
                rows={(((selectedFacility.restrictions as Row[]) ?? []) as Row[]).map(
                  (restriction) => [
                    text(restriction.restrictionType),
                    statusLabel(restriction.status),
                    text(restriction.reason),
                    date(restriction.startsAt),
                    restriction.status === 'ACTIVE' && permissions.restrictionClear ? (
                      <button
                        key="clear"
                        type="button"
                        className={secondaryButtonClass}
                        onClick={() => {
                          const reason = window.prompt(t.restrictions.clearanceReason);
                          if (reason)
                            void post(`/restrictions/${text(restriction.id)}/clear`, { reason });
                        }}
                      >
                        {t.restrictions.clear}
                      </button>
                    ) : null,
                  ],
                )}
              />
              {permissions.restrictionRecord ? (
                <form
                  className="grid gap-2 sm:grid-cols-3"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const fd = new FormData(event.currentTarget);
                    void post(
                      `/facilities/${text(selectedFacility.id)}/restrictions`,
                      {
                        facilityId: text(selectedFacility.id),
                        restrictionType: formValue(fd, 'restrictionType'),
                        reason: formValue(fd, 'reason'),
                      },
                      event.currentTarget,
                    );
                  }}
                >
                  <Field label={t.restrictions.restrictionType}>
                    <select name="restrictionType" className={inputClass}>
                      <option value="UNSAFE">{t.restrictions.unsafe}</option>
                      <option value="UNAVAILABLE">{t.restrictions.unavailable}</option>
                      <option value="RESTRICTED">{t.restrictions.restricted}</option>
                    </select>
                  </Field>
                  <Field label={t.common.reason} required>
                    <input name="reason" className={inputClass} required />
                  </Field>
                  <div className="flex items-end">
                    <button type="submit" className={secondaryButtonClass} disabled={busy}>
                      {t.restrictions.record}
                    </button>
                  </div>
                </form>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {tab === 'components' ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-ink/10 bg-white p-4">
            <p className="text-sm text-ink/70">{t.components.subtitle}</p>
            <div className="mt-3 max-w-md">
              <Field label={t.common.facility}>
                <select
                  className={inputClass}
                  value={text(selectedFacility?.id)}
                  onChange={(event) => {
                    if (event.target.value) void loadFacility(event.target.value);
                  }}
                >
                  <option value="">{t.common.select}</option>
                  {facilityRows.map((facility) => (
                    <option key={facility.id} value={facility.id}>
                      {facility.code} — {label(facility, locale)}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          </div>
          {permissions.facilitiesManage ? (
            <form
              className="grid gap-3 rounded-xl border border-ink/10 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4"
              onSubmit={(event) => {
                event.preventDefault();
                const fd = new FormData(event.currentTarget);
                const facilityId = formValue(fd, 'facilityId');
                void post(
                  `/facilities/${facilityId}/components`,
                  {
                    facilityId,
                    code: formValue(fd, 'code').toUpperCase(),
                    nameEn: formValue(fd, 'nameEn'),
                    nameAr: formValue(fd, 'nameAr'),
                    componentType: formValue(fd, 'componentType'),
                    fixedAssetId: nullable(formValue(fd, 'fixedAssetId')),
                    manufacturer: nullable(formValue(fd, 'manufacturer')),
                    model: nullable(formValue(fd, 'model')),
                    serialNumber: nullable(formValue(fd, 'serialNumber')),
                    warrantyStart: nullable(formValue(fd, 'warrantyStart')),
                    warrantyEnd: nullable(formValue(fd, 'warrantyEnd')),
                    status: 'OPERATIONAL',
                  },
                  event.currentTarget,
                );
              }}
            >
              <h3 className="sm:col-span-2 lg:col-span-4 font-semibold text-ink">
                {t.components.create}
              </h3>
              <Field label={t.common.facility} required>
                <select
                  name="facilityId"
                  className={inputClass}
                  defaultValue={text(selectedFacility?.id)}
                  required
                >
                  <option value="">{t.common.select}</option>
                  {facilityRows.map((facility) => (
                    <option key={facility.id} value={facility.id}>
                      {facility.code} — {label(facility, locale)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t.common.code} required>
                <input name="code" className={inputClass} required />
              </Field>
              <Field label={t.common.nameEn} required>
                <input name="nameEn" className={inputClass} required />
              </Field>
              <Field label={t.common.nameAr} required>
                <input name="nameAr" className={inputClass} required />
              </Field>
              <Field label={t.components.componentType}>
                <select name="componentType" className={inputClass}>
                  {COMPONENT_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t.components.fixedAsset}>
                <select name="fixedAssetId" className={inputClass} defaultValue="">
                  <option value="">—</option>
                  {assetRows.map((asset) => (
                    <option key={asset.id} value={asset.id}>
                      {asset.assetNumber} — {label(asset, locale)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t.components.manufacturer}>
                <input name="manufacturer" className={inputClass} />
              </Field>
              <Field label={t.components.model}>
                <input name="model" className={inputClass} />
              </Field>
              <Field label={t.components.serialNumber}>
                <input name="serialNumber" className={inputClass} />
              </Field>
              <Field label={t.components.warrantyStart}>
                <input name="warrantyStart" type="date" className={inputClass} />
              </Field>
              <Field label={t.components.warrantyEnd}>
                <input name="warrantyEnd" type="date" className={inputClass} />
              </Field>
              <div className="sm:col-span-2 lg:col-span-4">
                <button type="submit" className={buttonClass} disabled={busy}>
                  {t.common.create}
                </button>
              </div>
            </form>
          ) : null}
          {selectedFacility ? (
            <div className="rounded-xl border border-ink/10 bg-white p-4">
              <h3 className="font-semibold text-ink">
                {text(selectedFacility.code)} — {t.facilities.components}
              </h3>
              <Table
                headers={[t.common.code, t.common.nameEn, t.common.type, t.common.status]}
                rows={(((selectedFacility.components as Row[]) ?? []) as Row[]).map((component) => [
                  text(component.code),
                  text(component.nameEn),
                  text(component.componentType),
                  text(component.status),
                ])}
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {tab === 'availability' ? (
        <div className="space-y-4">
          {permissions.availabilityManage ? (
            <form
              className="grid gap-3 rounded-xl border border-ink/10 bg-white p-4 sm:grid-cols-3"
              onSubmit={(event) => {
                event.preventDefault();
                const fd = new FormData(event.currentTarget);
                void post(
                  '/availability',
                  {
                    facilityId: formValue(fd, 'facilityId'),
                    status: formValue(fd, 'status'),
                    reason: formValue(fd, 'reason'),
                  },
                  event.currentTarget,
                );
              }}
            >
              <h3 className="sm:col-span-3 font-semibold text-ink">{t.availability.update}</h3>
              <Field label={t.common.facility} required>
                <select name="facilityId" className={inputClass} required>
                  <option value="">{t.common.select}</option>
                  {facilityRows.map((facility) => (
                    <option key={facility.id} value={facility.id}>
                      {facility.code} — {label(facility, locale)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t.common.status}>
                <select name="status" className={inputClass}>
                  {FACILITY_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {statusLabel(status)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t.common.reason} required>
                <input name="reason" className={inputClass} required />
              </Field>
              <div className="sm:col-span-3">
                <button type="submit" className={buttonClass} disabled={busy}>
                  {t.common.save}
                </button>
              </div>
            </form>
          ) : null}
          <div className="rounded-xl border border-ink/10 bg-white p-4">
            <Table
              headers={[
                t.common.code,
                t.common.nameEn,
                t.common.status,
                t.availability.activeRestrictions,
                t.availability.openDowntime,
              ]}
              rows={rows.map((row) => [
                text(row.code),
                label(row as unknown as Option, locale),
                statusLabel(row.status),
                (((row.restrictions as Row[]) ?? []) as Row[]).length,
                (((row.downtime as Row[]) ?? []) as Row[]).filter((item) => !item.endAt).length,
              ])}
            />
          </div>
        </div>
      ) : null}

      {tab === 'requests' ? (
        <div className="space-y-4">
          {permissions.requestCreate ? (
            <form
              className="grid gap-3 rounded-xl border border-ink/10 bg-white p-4 sm:grid-cols-2 lg:grid-cols-3"
              onSubmit={(event) => {
                event.preventDefault();
                const fd = new FormData(event.currentTarget);
                void post(
                  '/requests',
                  {
                    branchId,
                    facilityId: formValue(fd, 'facilityId'),
                    categoryId: formValue(fd, 'categoryId'),
                    priorityId: formValue(fd, 'priorityId'),
                    requestedByEmployeeId: nullable(formValue(fd, 'requestedByEmployeeId')),
                    description: formValue(fd, 'description'),
                    location: nullable(formValue(fd, 'location')),
                    operationalImpact: nullable(formValue(fd, 'operationalImpact')),
                    safetyRisk: fd.get('safetyRisk') === 'on',
                    submit: fd.get('submit') === 'on',
                  },
                  event.currentTarget,
                );
              }}
            >
              <h3 className="sm:col-span-2 lg:col-span-3 font-semibold text-ink">
                {t.requests.create}
              </h3>
              <Field label={t.common.facility} required>
                <select name="facilityId" className={inputClass} required>
                  <option value="">{t.common.select}</option>
                  {facilityRows.map((facility) => (
                    <option key={facility.id} value={facility.id}>
                      {facility.code} — {label(facility, locale)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t.common.category} required>
                <select name="categoryId" className={inputClass} required>
                  {options.categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {label(category, locale)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t.common.priority} required>
                <select name="priorityId" className={inputClass} required>
                  {options.priorities.map((priority) => (
                    <option key={priority.id} value={priority.id}>
                      {label(priority, locale)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t.requests.requestedBy}>
                <select name="requestedByEmployeeId" className={inputClass} defaultValue="">
                  <option value="">—</option>
                  {employeeRows.map((employee) => (
                    <option key={employee.id} value={employee.id}>
                      {employee.employeeNumber} — {label(employee, locale)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t.common.location}>
                <input name="location" className={inputClass} />
              </Field>
              <Field label={t.common.description} required>
                <input name="description" className={inputClass} required />
              </Field>
              <Field label={t.requests.operationalImpact}>
                <input name="operationalImpact" className={inputClass} />
              </Field>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="safetyRisk" /> {t.requests.safetyRisk}
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="submit" defaultChecked /> {t.requests.submit}
              </label>
              <div className="sm:col-span-2 lg:col-span-3">
                <button type="submit" className={buttonClass} disabled={busy}>
                  {t.common.create}
                </button>
              </div>
            </form>
          ) : null}
          <div className="rounded-xl border border-ink/10 bg-white p-4">
            <Table
              headers={[
                t.common.request,
                t.common.facility,
                t.common.priority,
                t.common.status,
                t.common.actions,
              ]}
              rows={rows.map((row) => {
                const id = text(row.id);
                const status = text(row.status);
                return [
                  `${text(row.requestNumber)} — ${text(row.description).slice(0, 60)}`,
                  text((row.facility as Row | undefined)?.code),
                  text((row.priority as Row | undefined)?.nameEn),
                  statusLabel(status),
                  <div key="actions" className="flex flex-wrap gap-1">
                    {status === 'DRAFT' && permissions.requestCreate ? (
                      <button
                        type="button"
                        className={secondaryButtonClass}
                        onClick={() => void post(`/requests/${id}/actions`, { action: 'SUBMIT' })}
                      >
                        {t.requests.submit}
                      </button>
                    ) : null}
                    {status === 'SUBMITTED' && permissions.requestReview ? (
                      <button
                        type="button"
                        className={secondaryButtonClass}
                        onClick={() => void post(`/requests/${id}/actions`, { action: 'REVIEW' })}
                      >
                        {t.requests.review}
                      </button>
                    ) : null}
                    {['SUBMITTED', 'UNDER_REVIEW'].includes(status) &&
                    permissions.requestApprove ? (
                      <button
                        type="button"
                        className={secondaryButtonClass}
                        onClick={() => void post(`/requests/${id}/actions`, { action: 'APPROVE' })}
                      >
                        {t.requests.approve}
                      </button>
                    ) : null}
                    {['SUBMITTED', 'UNDER_REVIEW'].includes(status) &&
                    permissions.requestApprove ? (
                      <button
                        type="button"
                        className={secondaryButtonClass}
                        onClick={() => {
                          const reason = window.prompt(t.common.reason);
                          if (reason)
                            void post(`/requests/${id}/actions`, { action: 'REJECT', reason });
                        }}
                      >
                        {t.requests.reject}
                      </button>
                    ) : null}
                    {status === 'APPROVED' && permissions.workOrderManage ? (
                      <button
                        type="button"
                        className={secondaryButtonClass}
                        onClick={() => void post(`/requests/${id}/work-order`, { approve: true })}
                      >
                        {t.requests.createWorkOrder}
                      </button>
                    ) : null}
                  </div>,
                ];
              })}
            />
          </div>
        </div>
      ) : null}

      {tab === 'workOrders' ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-ink/10 bg-white p-4">
            <Table
              headers={[
                t.common.workOrder,
                t.common.facility,
                t.common.priority,
                t.common.status,
                t.common.technician,
                t.common.actions,
              ]}
              rows={rows.map((row) => [
                `${text(row.workOrderNumber)} — ${text(row.title).slice(0, 60)}`,
                text((row.facility as Row | undefined)?.code),
                text((row.priority as Row | undefined)?.nameEn),
                statusLabel(row.status),
                text((row.assignedEmployee as Row | undefined)?.nameEn),
                <button
                  key="view"
                  type="button"
                  className={secondaryButtonClass}
                  onClick={() => void loadOrder(text(row.id))}
                >
                  {t.common.view}
                </button>,
              ])}
            />
          </div>
          {selectedOrder ? (
            <div className="space-y-4 rounded-xl border border-ink/10 bg-white p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-lg font-semibold text-ink">
                    {text(selectedOrder.workOrderNumber)} — {text(selectedOrder.title)}
                  </h3>
                  <p className="text-sm text-ink/60">
                    {statusLabel(selectedOrder.status)} · {t.workOrders.estimatedCost}:{' '}
                    {money(selectedOrder.estimatedCostMinor)} · {t.workOrders.actualCost}:{' '}
                    {money(selectedOrder.actualCostMinor)}
                  </p>
                  {selectedOrder.safetyCritical ? (
                    <p className="text-sm font-semibold text-rose-700">
                      {t.inspections.safetyCritical}
                    </p>
                  ) : null}
                </div>
                <button
                  type="button"
                  className={secondaryButtonClass}
                  onClick={() => setSelectedOrder(null)}
                >
                  {t.common.cancel}
                </button>
              </div>
              <p className="text-sm text-ink/80">{text(selectedOrder.description)}</p>
              <div className="flex flex-wrap gap-2">
                {text(selectedOrder.status) === 'DRAFT' && permissions.workOrderManage ? (
                  <button
                    type="button"
                    className={buttonClass}
                    onClick={() =>
                      void post(`/work-orders/${text(selectedOrder.id)}/actions`, {
                        action: 'APPROVE',
                      })
                    }
                  >
                    {t.workOrders.approve}
                  </button>
                ) : null}
                {text(selectedOrder.status) === 'APPROVED' && permissions.workOrderAssign ? (
                  <button
                    type="button"
                    className={buttonClass}
                    onClick={() =>
                      void post(`/work-orders/${text(selectedOrder.id)}/actions`, {
                        action: 'ASSIGN',
                        assignedEmployeeId: employeeRows[0]?.id ?? null,
                        teamId: teamRows[0]?.id ?? null,
                      })
                    }
                  >
                    {t.workOrders.assign}
                  </button>
                ) : null}
                {['ASSIGNED', 'SCHEDULED'].includes(text(selectedOrder.status)) &&
                permissions.workOrderManage ? (
                  <button
                    type="button"
                    className={buttonClass}
                    onClick={() =>
                      void post(`/work-orders/${text(selectedOrder.id)}/actions`, {
                        action: 'START',
                      })
                    }
                  >
                    {t.workOrders.start}
                  </button>
                ) : null}
                {['IN_PROGRESS', 'WAITING_FOR_PARTS', 'WAITING_FOR_SUPPLIER', 'ON_HOLD'].includes(
                  text(selectedOrder.status),
                ) && permissions.workOrderComplete ? (
                  <button
                    type="button"
                    className={buttonClass}
                    onClick={() => {
                      const notes = window.prompt(t.workOrders.completionNotes);
                      if (notes)
                        void post(`/work-orders/${text(selectedOrder.id)}/actions`, {
                          action: 'COMPLETE',
                          completionNotes: notes,
                        });
                    }}
                  >
                    {t.workOrders.complete}
                  </button>
                ) : null}
                {['COMPLETED', 'AWAITING_VERIFICATION'].includes(text(selectedOrder.status)) &&
                permissions.workOrderVerify ? (
                  <button
                    type="button"
                    className={buttonClass}
                    onClick={() =>
                      void post(`/work-orders/${text(selectedOrder.id)}/actions`, {
                        action: 'VERIFY',
                      })
                    }
                  >
                    {t.workOrders.verify}
                  </button>
                ) : null}
                {text(selectedOrder.status) === 'VERIFIED' && permissions.workOrderClose ? (
                  <button
                    type="button"
                    className={buttonClass}
                    onClick={() =>
                      void post(`/work-orders/${text(selectedOrder.id)}/actions`, {
                        action: 'CLOSE',
                      })
                    }
                  >
                    {t.workOrders.close}
                  </button>
                ) : null}
                {text(selectedOrder.status) === 'CLOSED' && permissions.workOrderReopen ? (
                  <button
                    type="button"
                    className={secondaryButtonClass}
                    onClick={() => {
                      const reason = window.prompt(t.common.reason);
                      if (reason)
                        void post(`/work-orders/${text(selectedOrder.id)}/actions`, {
                          action: 'REOPEN',
                          reason,
                        });
                    }}
                  >
                    {t.workOrders.reopen}
                  </button>
                ) : null}
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                <div>
                  <h4 className="font-semibold text-ink">{t.workOrders.materials}</h4>
                  <Table
                    headers={[
                      t.workOrders.item,
                      t.workOrders.requestedQuantity,
                      t.workOrders.issuedQuantity,
                      t.common.status,
                    ]}
                    rows={(((selectedOrder.materials as Row[]) ?? []) as Row[]).map((material) => [
                      text((material.item as Row | undefined)?.nameEn),
                      text(material.requestedQuantity),
                      text(material.issuedQuantity),
                      statusLabel(material.status),
                    ])}
                  />
                  {permissions.materialsRequest ? (
                    <form
                      className="mt-3 grid gap-2 sm:grid-cols-2"
                      onSubmit={(event) => {
                        event.preventDefault();
                        const fd = new FormData(event.currentTarget);
                        void post(
                          `/work-orders/${text(selectedOrder.id)}/materials`,
                          {
                            warehouseId: formValue(fd, 'warehouseId'),
                            lines: [
                              {
                                itemId: formValue(fd, 'itemId'),
                                requestedQuantity: Number(formValue(fd, 'requestedQuantity')),
                              },
                            ],
                          },
                          event.currentTarget,
                        );
                      }}
                    >
                      <Field label={t.workOrders.warehouse} required>
                        <select name="warehouseId" className={inputClass} required>
                          {warehouseRows.map((warehouse) => (
                            <option key={warehouse.id} value={warehouse.id}>
                              {warehouse.code} — {label(warehouse, locale)}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <Field label={t.workOrders.item} required>
                        <select name="itemId" className={inputClass} required>
                          {options.items.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.code} — {label(item, locale)}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <Field label={t.workOrders.requestedQuantity} required>
                        <input
                          name="requestedQuantity"
                          type="number"
                          min="1"
                          className={inputClass}
                          required
                        />
                      </Field>
                      <div className="flex items-end">
                        <button type="submit" className={buttonClass} disabled={busy}>
                          {t.workOrders.requestMaterials}
                        </button>
                      </div>
                    </form>
                  ) : null}
                </div>
                <div>
                  <h4 className="font-semibold text-ink">{t.workOrders.costs}</h4>
                  {permissions.costView ? (
                    <Table
                      headers={[t.workOrders.costType, t.workOrders.costStatus, t.common.amount]}
                      rows={(((selectedOrder.costs as Row[]) ?? []) as Row[]).map((cost) => [
                        text(cost.costType),
                        statusLabel(cost.status),
                        money(cost.amountMinor),
                      ])}
                    />
                  ) : null}
                  {permissions.costManage ? (
                    <form
                      className="mt-3 grid gap-2 sm:grid-cols-2"
                      onSubmit={(event) => {
                        event.preventDefault();
                        const fd = new FormData(event.currentTarget);
                        void post(
                          `/work-orders/${text(selectedOrder.id)}/costs`,
                          {
                            costType: formValue(fd, 'costType'),
                            status: formValue(fd, 'status'),
                            amountMinor: Number(formValue(fd, 'amountMinor')),
                            currencyCode: formValue(fd, 'currencyCode'),
                            notes: nullable(formValue(fd, 'notes')),
                          },
                          event.currentTarget,
                        );
                      }}
                    >
                      <Field label={t.workOrders.costType}>
                        <select name="costType" className={inputClass}>
                          {COST_TYPES.map((type) => (
                            <option key={type} value={type}>
                              {type}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <Field label={t.workOrders.costStatus}>
                        <select name="status" className={inputClass}>
                          {COST_STATUSES.map((status) => (
                            <option key={status} value={status}>
                              {statusLabel(status)}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <Field label={t.common.amount} required>
                        <input
                          name="amountMinor"
                          type="number"
                          min="0"
                          className={inputClass}
                          required
                        />
                      </Field>
                      <Field label={t.common.currency} required>
                        <input
                          name="currencyCode"
                          className={inputClass}
                          defaultValue="SAR"
                          required
                        />
                      </Field>
                      <Field label={t.common.notes}>
                        <input name="notes" className={inputClass} />
                      </Field>
                      <div className="flex items-end">
                        <button type="submit" className={buttonClass} disabled={busy}>
                          {t.workOrders.addCost}
                        </button>
                      </div>
                    </form>
                  ) : null}
                </div>
              </div>
              <div>
                <h4 className="font-semibold text-ink">{t.workOrders.contractorServices}</h4>
                <Table
                  headers={[
                    t.common.supplier,
                    t.workOrders.serviceType,
                    t.common.date,
                    t.common.status,
                  ]}
                  rows={(((selectedOrder.contractorServices as Row[]) ?? []) as Row[]).map(
                    (service) => [
                      text((service.supplier as Row | undefined)?.nameEn),
                      text(service.serviceType),
                      date(service.serviceDate),
                      statusLabel(service.reviewStatus),
                    ],
                  )}
                />
                {permissions.contractorManage ? (
                  <form
                    className="mt-3 grid gap-2 sm:grid-cols-3"
                    onSubmit={(event) => {
                      event.preventDefault();
                      const fd = new FormData(event.currentTarget);
                      void post(
                        `/work-orders/${text(selectedOrder.id)}/contractor-services`,
                        {
                          supplierId: formValue(fd, 'supplierId'),
                          serviceType: formValue(fd, 'serviceType'),
                          serviceDate: formValue(fd, 'serviceDate'),
                          actualCostMinor: formValue(fd, 'actualCostMinor')
                            ? Number(formValue(fd, 'actualCostMinor'))
                            : null,
                          notes: nullable(formValue(fd, 'notes')),
                        },
                        event.currentTarget,
                      );
                    }}
                  >
                    <Field label={t.common.supplier} required>
                      <select name="supplierId" className={inputClass} required>
                        {supplierRows.map((supplier) => (
                          <option key={supplier.id} value={supplier.id}>
                            {supplier.code} — {label(supplier, locale)}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label={t.workOrders.serviceType} required>
                      <input name="serviceType" className={inputClass} required />
                    </Field>
                    <Field label={t.workOrders.serviceDate} required>
                      <input name="serviceDate" type="date" className={inputClass} required />
                    </Field>
                    <Field label={t.workOrders.actualCostValue}>
                      <input name="actualCostMinor" type="number" min="0" className={inputClass} />
                    </Field>
                    <Field label={t.common.notes}>
                      <input name="notes" className={inputClass} />
                    </Field>
                    <div className="flex items-end">
                      <button type="submit" className={buttonClass} disabled={busy}>
                        {t.workOrders.addContractorService}
                      </button>
                    </div>
                  </form>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {tab === 'preventive' ? (
        <div className="space-y-4">
          {permissions.preventiveManage ? (
            <form
              className="grid gap-3 rounded-xl border border-ink/10 bg-white p-4 sm:grid-cols-2 lg:grid-cols-3"
              onSubmit={(event) => {
                event.preventDefault();
                const fd = new FormData(event.currentTarget);
                void post(
                  '/preventive-plans',
                  {
                    branchId,
                    facilityId: nullable(formValue(fd, 'facilityId')),
                    fixedAssetId: nullable(formValue(fd, 'fixedAssetId')),
                    categoryId: formValue(fd, 'categoryId'),
                    title: formValue(fd, 'title'),
                    taskDescription: formValue(fd, 'taskDescription'),
                    frequency: formValue(fd, 'frequency'),
                    intervalDays: formValue(fd, 'intervalDays')
                      ? Number(formValue(fd, 'intervalDays'))
                      : null,
                    nextDueDate: formValue(fd, 'nextDueDate'),
                    teamId: nullable(formValue(fd, 'teamId')),
                    estimatedMinutes: formValue(fd, 'estimatedMinutes')
                      ? Number(formValue(fd, 'estimatedMinutes'))
                      : null,
                    requiredMaterialsNotes: nullable(formValue(fd, 'requiredMaterialsNotes')),
                    approvalRequired: fd.get('approvalRequired') === 'on',
                  },
                  event.currentTarget,
                );
              }}
            >
              <h3 className="sm:col-span-2 lg:col-span-3 font-semibold text-ink">
                {t.preventive.create}
              </h3>
              <Field label={t.common.facility}>
                <select name="facilityId" className={inputClass} defaultValue="">
                  <option value="">—</option>
                  {facilityRows.map((facility) => (
                    <option key={facility.id} value={facility.id}>
                      {facility.code} — {label(facility, locale)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t.common.asset}>
                <select name="fixedAssetId" className={inputClass} defaultValue="">
                  <option value="">—</option>
                  {assetRows.map((asset) => (
                    <option key={asset.id} value={asset.id}>
                      {asset.assetNumber} — {label(asset, locale)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t.common.category} required>
                <select name="categoryId" className={inputClass} required>
                  {options.categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {label(category, locale)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t.common.title} required>
                <input name="title" className={inputClass} required />
              </Field>
              <Field label={t.common.description} required>
                <input name="taskDescription" className={inputClass} required />
              </Field>
              <Field label={t.preventive.frequency}>
                <select name="frequency" className={inputClass}>
                  {PREVENTIVE_FREQUENCIES.map((frequency) => (
                    <option key={frequency} value={frequency}>
                      {frequency}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t.preventive.intervalDays}>
                <input name="intervalDays" type="number" min="1" className={inputClass} />
              </Field>
              <Field label={t.preventive.nextDue} required>
                <input name="nextDueDate" type="date" className={inputClass} required />
              </Field>
              <Field label={t.common.team}>
                <select name="teamId" className={inputClass} defaultValue="">
                  <option value="">—</option>
                  {teamRows.map((team) => (
                    <option key={team.id} value={team.id}>
                      {label(team, locale)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t.preventive.estimatedMinutes}>
                <input name="estimatedMinutes" type="number" min="1" className={inputClass} />
              </Field>
              <Field label={t.preventive.materialsNotes}>
                <input name="requiredMaterialsNotes" className={inputClass} />
              </Field>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="approvalRequired" /> {t.preventive.approvalRequired}
              </label>
              <div className="sm:col-span-2 lg:col-span-3">
                <button type="submit" className={buttonClass} disabled={busy}>
                  {t.common.create}
                </button>
              </div>
            </form>
          ) : null}
          {permissions.preventiveManage ? (
            <button
              type="button"
              className={secondaryButtonClass}
              onClick={() => void post('/preventive-plans/generate', { branchId })}
            >
              {t.preventive.generateDue}
            </button>
          ) : null}
          <div className="rounded-xl border border-ink/10 bg-white p-4">
            <Table
              headers={[
                t.common.code,
                t.common.title,
                t.common.facility,
                t.preventive.frequency,
                t.preventive.nextDue,
                t.common.status,
              ]}
              rows={rows.map((row) => [
                text(row.planNumber),
                text(row.title),
                text((row.facility as Row | undefined)?.code),
                text(row.frequency),
                date(row.nextDueDate),
                row.isActive ? t.common.active : t.common.inactive,
              ])}
            />
          </div>
        </div>
      ) : null}

      {tab === 'inspections' ? (
        <div className="space-y-4">
          {permissions.inspectionPerform ? (
            <form
              className="grid gap-3 rounded-xl border border-ink/10 bg-white p-4 sm:grid-cols-2 lg:grid-cols-3"
              onSubmit={(event) => {
                event.preventDefault();
                const fd = new FormData(event.currentTarget);
                void post(
                  '/inspections',
                  {
                    branchId,
                    facilityId: nullable(formValue(fd, 'facilityId')),
                    fixedAssetId: nullable(formValue(fd, 'fixedAssetId')),
                    workOrderId: nullable(formValue(fd, 'workOrderId')),
                    inspectorEmployeeId: formValue(fd, 'inspectorEmployeeId'),
                    inspectionDate: formValue(fd, 'inspectionDate') || null,
                    notes: nullable(formValue(fd, 'notes')),
                  },
                  event.currentTarget,
                );
              }}
            >
              <h3 className="sm:col-span-2 lg:col-span-3 font-semibold text-ink">
                {t.inspections.create}
              </h3>
              <Field label={t.common.facility}>
                <select name="facilityId" className={inputClass} defaultValue="">
                  <option value="">—</option>
                  {facilityRows.map((facility) => (
                    <option key={facility.id} value={facility.id}>
                      {facility.code} — {label(facility, locale)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t.common.asset}>
                <select name="fixedAssetId" className={inputClass} defaultValue="">
                  <option value="">—</option>
                  {assetRows.map((asset) => (
                    <option key={asset.id} value={asset.id}>
                      {asset.assetNumber} — {label(asset, locale)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t.common.workOrder}>
                <select name="workOrderId" className={inputClass} defaultValue="">
                  <option value="">—</option>
                  {workOrderRows.map((order) => (
                    <option key={order.id} value={order.id}>
                      {text((order as unknown as Row).workOrderNumber)} — {label(order, locale)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t.inspections.inspector} required>
                <select name="inspectorEmployeeId" className={inputClass} required>
                  {employeeRows.map((employee) => (
                    <option key={employee.id} value={employee.id}>
                      {employee.employeeNumber} — {label(employee, locale)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t.inspections.inspectionDate}>
                <input name="inspectionDate" type="date" className={inputClass} />
              </Field>
              <Field label={t.common.notes}>
                <input name="notes" className={inputClass} />
              </Field>
              <div className="sm:col-span-2 lg:col-span-3">
                <button type="submit" className={buttonClass} disabled={busy}>
                  {t.common.create}
                </button>
              </div>
            </form>
          ) : null}
          <div className="rounded-xl border border-ink/10 bg-white p-4">
            <Table
              headers={[
                t.common.code,
                t.common.facility,
                t.inspections.inspector,
                t.common.date,
                t.inspections.overallResult,
                t.common.actions,
              ]}
              rows={rows.map((row) => [
                text(row.inspectionNumber),
                text((row.facility as Row | undefined)?.code),
                text((row.inspector as Row | undefined)?.nameEn),
                date(row.inspectionDate),
                text(row.overallResult) || text(row.status),
                <button
                  key="view"
                  type="button"
                  className={secondaryButtonClass}
                  onClick={() => setSelectedInspection(row)}
                >
                  {t.common.view}
                </button>,
              ])}
            />
          </div>
          {selectedInspection ? (
            <form
              className="space-y-3 rounded-xl border border-ink/10 bg-white p-4"
              onSubmit={(event) => {
                event.preventDefault();
                const fd = new FormData(event.currentTarget);
                const items = ((selectedInspection.items as Row[]) ?? []).map((item) => ({
                  sequence: Number(item.sequence),
                  result: formValue(fd, `result-${text(item.sequence)}`),
                  actualCondition: nullable(formValue(fd, `condition-${text(item.sequence)}`)),
                  notes: nullable(formValue(fd, `notes-${text(item.sequence)}`)),
                }));
                void post(
                  `/inspections/${text(selectedInspection.id)}/complete`,
                  {
                    items,
                    notes: nullable(formValue(fd, 'notes')),
                    exceptionReason: nullable(formValue(fd, 'exceptionReason')),
                  },
                  event.currentTarget,
                );
              }}
            >
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-ink">
                  {text(selectedInspection.inspectionNumber)} — {t.inspections.complete}
                </h3>
                <button
                  type="button"
                  className={secondaryButtonClass}
                  onClick={() => setSelectedInspection(null)}
                >
                  {t.common.cancel}
                </button>
              </div>
              <Table
                headers={[
                  t.inspections.items,
                  t.inspections.actualCondition,
                  t.inspections.overallResult,
                ]}
                rows={((selectedInspection.items as Row[]) ?? []).map((item) => [
                  text(item.itemEn),
                  <input
                    key="actual"
                    name={`condition-${text(item.sequence)}`}
                    className={inputClass}
                    defaultValue={text(item.actualCondition)}
                  />,
                  <select
                    key="result"
                    name={`result-${text(item.sequence)}`}
                    className={inputClass}
                    defaultValue={text(item.result)}
                  >
                    <option value="PASS">{t.inspections.pass}</option>
                    <option value="FAIL">{t.inspections.fail}</option>
                    <option value="NOT_APPLICABLE">{t.inspections.notApplicable}</option>
                  </select>,
                ])}
              />
              <Field label={t.common.notes}>
                <input name="notes" className={inputClass} />
              </Field>
              <Field label={t.inspections.exceptionReason}>
                <input name="exceptionReason" className={inputClass} />
              </Field>
              <button type="submit" className={buttonClass} disabled={busy}>
                {t.inspections.complete}
              </button>
            </form>
          ) : null}
        </div>
      ) : null}

      {tab === 'teams' ? (
        <div className="space-y-4">
          {permissions.teamManage ? (
            <form
              className="grid gap-3 rounded-xl border border-ink/10 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4"
              onSubmit={(event) => {
                event.preventDefault();
                const fd = new FormData(event.currentTarget);
                void post(
                  '/teams',
                  {
                    branchId,
                    code: formValue(fd, 'code').toUpperCase(),
                    nameEn: formValue(fd, 'nameEn'),
                    nameAr: formValue(fd, 'nameAr'),
                    supervisorEmployeeId: nullable(formValue(fd, 'supervisorEmployeeId')),
                  },
                  event.currentTarget,
                );
              }}
            >
              <h3 className="sm:col-span-2 lg:col-span-4 font-semibold text-ink">
                {t.teams.create}
              </h3>
              <Field label={t.common.code} required>
                <input name="code" className={inputClass} required />
              </Field>
              <Field label={t.common.nameEn} required>
                <input name="nameEn" className={inputClass} required />
              </Field>
              <Field label={t.common.nameAr} required>
                <input name="nameAr" className={inputClass} required />
              </Field>
              <Field label={t.teams.supervisor}>
                <select name="supervisorEmployeeId" className={inputClass} defaultValue="">
                  <option value="">—</option>
                  {employeeRows.map((employee) => (
                    <option key={employee.id} value={employee.id}>
                      {employee.employeeNumber} — {label(employee, locale)}
                    </option>
                  ))}
                </select>
              </Field>
              <div className="sm:col-span-2 lg:col-span-4">
                <button type="submit" className={buttonClass} disabled={busy}>
                  {t.common.create}
                </button>
              </div>
            </form>
          ) : null}
          <div className="rounded-xl border border-ink/10 bg-white p-4">
            <Table
              headers={[t.common.code, t.common.nameEn, t.teams.supervisor, t.teams.members]}
              rows={rows.map((row) => [
                text(row.code),
                text(row.nameEn),
                text((row.supervisor as Row | undefined)?.nameEn),
                ((row.members as Row[]) ?? []).length,
              ])}
            />
          </div>
        </div>
      ) : null}

      {tab === 'contractors' ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-ink/10 bg-white p-4">
            <h3 className="font-semibold text-ink">{t.contractors.supplierDirectory}</h3>
            <p className="mt-1 text-sm text-ink/70">{t.contractors.subtitle}</p>
            {supplierRows.length === 0 ? (
              <p className="mt-3 text-sm text-amber-700">{t.contractors.noSuppliers}</p>
            ) : (
              <div className="mt-3">
                <Table
                  headers={[t.common.code, t.common.nameEn]}
                  rows={supplierRows.map((supplier) => [
                    text(supplier.code),
                    label(supplier, locale),
                  ])}
                />
              </div>
            )}
          </div>
          <div className="rounded-xl border border-ink/10 bg-white p-4">
            <h3 className="font-semibold text-ink">{t.contractors.services}</h3>
            <Table
              headers={[
                t.common.contract,
                t.common.supplier,
                t.common.startDate,
                t.common.endDate,
                t.warranties.renewalStatus,
              ]}
              rows={rows.map((row) => [
                text(row.contractNumber),
                text((row.supplier as Row | undefined)?.nameEn),
                date(row.startDate),
                date(row.endDate),
                text(row.renewalStatus),
              ])}
            />
          </div>
        </div>
      ) : null}

      {tab === 'warranties' ? (
        <div className="space-y-4">
          {permissions.contractManage ? (
            <form
              className="grid gap-3 rounded-xl border border-ink/10 bg-white p-4 sm:grid-cols-2 lg:grid-cols-3"
              onSubmit={(event) => {
                event.preventDefault();
                const fd = new FormData(event.currentTarget);
                void post(
                  '/contracts',
                  {
                    branchId,
                    supplierId: formValue(fd, 'supplierId'),
                    title: formValue(fd, 'title'),
                    contractType: formValue(fd, 'contractType'),
                    startDate: formValue(fd, 'startDate'),
                    endDate: formValue(fd, 'endDate'),
                    responseHours: formValue(fd, 'responseHours')
                      ? Number(formValue(fd, 'responseHours'))
                      : null,
                    serviceFrequency: nullable(formValue(fd, 'serviceFrequency')),
                    notes: nullable(formValue(fd, 'notes')),
                  },
                  event.currentTarget,
                );
              }}
            >
              <h3 className="sm:col-span-2 lg:col-span-3 font-semibold text-ink">
                {t.warranties.create}
              </h3>
              <Field label={t.common.supplier} required>
                <select name="supplierId" className={inputClass} required>
                  {supplierRows.map((supplier) => (
                    <option key={supplier.id} value={supplier.id}>
                      {supplier.code} — {label(supplier, locale)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t.common.title} required>
                <input name="title" className={inputClass} required />
              </Field>
              <Field label={t.common.type} required>
                <input name="contractType" className={inputClass} required />
              </Field>
              <Field label={t.common.startDate} required>
                <input name="startDate" type="date" className={inputClass} required />
              </Field>
              <Field label={t.common.endDate} required>
                <input name="endDate" type="date" className={inputClass} required />
              </Field>
              <Field label={t.warranties.responseHours}>
                <input name="responseHours" type="number" min="1" className={inputClass} />
              </Field>
              <Field label={t.warranties.serviceFrequency}>
                <input name="serviceFrequency" className={inputClass} />
              </Field>
              <Field label={t.common.notes}>
                <input name="notes" className={inputClass} />
              </Field>
              <div className="sm:col-span-2 lg:col-span-3">
                <button type="submit" className={buttonClass} disabled={busy}>
                  {t.common.create}
                </button>
              </div>
            </form>
          ) : null}
          <div className="rounded-xl border border-ink/10 bg-white p-4">
            <Table
              headers={[
                t.common.contract,
                t.common.title,
                t.common.supplier,
                t.common.startDate,
                t.common.endDate,
                t.warranties.renewalStatus,
              ]}
              rows={rows.map((row) => [
                text(row.contractNumber),
                text(row.title),
                text((row.supplier as Row | undefined)?.nameEn),
                date(row.startDate),
                date(row.endDate),
                text(row.renewalStatus),
              ])}
            />
          </div>
        </div>
      ) : null}

      {tab === 'reports' ? (
        <div className="space-y-4">
          <form
            className="grid gap-3 rounded-xl border border-ink/10 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4"
            onSubmit={async (event) => {
              event.preventDefault();
              const fd = new FormData(event.currentTarget);
              try {
                const params = new URLSearchParams({ report: formValue(fd, 'report') });
                if (branchId) params.set('branchId', branchId);
                if (formValue(fd, 'from')) params.set('from', formValue(fd, 'from'));
                if (formValue(fd, 'to')) params.set('to', formValue(fd, 'to'));
                const payload = await fetchJson(`${BASE}/reports?${params.toString()}`);
                setReport(
                  payload as unknown as {
                    title: string;
                    columns: Array<{ key: string; label: string }>;
                    rows: Row[];
                  },
                );
              } catch (reportError) {
                setError(reportError instanceof Error ? reportError.message : t.common.error);
              }
            }}
          >
            <h3 className="sm:col-span-2 lg:col-span-4 font-semibold text-ink">
              {t.reports.title}
            </h3>
            <Field label={t.reports.report} required>
              <select name="report" className={inputClass}>
                <option value="FACILITY_DIRECTORY">{t.reports.facilityDirectory}</option>
                <option value="REQUESTS">{t.reports.requests}</option>
                <option value="WORK_ORDERS">{t.reports.workOrders}</option>
                <option value="PREVENTIVE_COMPLIANCE">{t.reports.preventiveCompliance}</option>
                <option value="OVERDUE_MAINTENANCE">{t.reports.overdueMaintenance}</option>
                <option value="TECHNICIAN_WORKLOAD">{t.reports.technicianWorkload}</option>
                <option value="CONTRACTOR_PERFORMANCE">{t.reports.contractorPerformance}</option>
                <option value="SPARE_PARTS">{t.reports.spareParts}</option>
                <option value="COSTS">{t.reports.costs}</option>
                <option value="DOWNTIME">{t.reports.downtime}</option>
                <option value="WARRANTY_EXPIRY">{t.reports.warrantyExpiry}</option>
              </select>
            </Field>
            <Field label={t.common.from}>
              <input name="from" type="date" className={inputClass} />
            </Field>
            <Field label={t.common.to}>
              <input name="to" type="date" className={inputClass} />
            </Field>
            <div className="flex items-end">
              <button type="submit" className={buttonClass} disabled={busy}>
                {t.common.generate}
              </button>
            </div>
          </form>
          {report ? (
            <div className="space-y-3 rounded-xl border border-ink/10 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold text-ink">
                  {report.title} · {t.reports.rows}: {report.rows.length}
                </h3>
                {permissions.reportExport ? (
                  <a
                    className={secondaryButtonClass}
                    href={`${BASE}/reports?report=${encodeURIComponent(text((report as unknown as Row).report))}&${branchId ? `branchId=${encodeURIComponent(branchId)}&` : ''}format=csv`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {t.reports.exportCsv}
                  </a>
                ) : null}
              </div>
              <Table
                headers={report.columns.map((column) => column.label)}
                rows={report.rows.map((row) =>
                  report.columns.map((column) => text(row[column.key])),
                )}
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {tab === 'settings' ? (
        <div className="space-y-4">
          {permissions.settingsManage ? (
            <form
              key={text(data.id) || 'settings'}
              className="grid gap-3 rounded-xl border border-ink/10 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4"
              onSubmit={(event) => {
                event.preventDefault();
                const fd = new FormData(event.currentTarget);
                void post(
                  '/settings',
                  {
                    branchId,
                    currencyCode: formValue(fd, 'currencyCode'),
                    requestPrefix: formValue(fd, 'requestPrefix'),
                    workOrderPrefix: formValue(fd, 'workOrderPrefix'),
                    planPrefix: formValue(fd, 'planPrefix'),
                    inspectionPrefix: formValue(fd, 'inspectionPrefix'),
                    contractPrefix: formValue(fd, 'contractPrefix'),
                    defaultResponseHours: Number(formValue(fd, 'defaultResponseHours')),
                    defaultCompletionDays: Number(formValue(fd, 'defaultCompletionDays')),
                    requireSeparateApprover: fd.get('requireSeparateApprover') === 'on',
                    allowSelfApproval: fd.get('allowSelfApproval') === 'on',
                    safetyVerificationRequired: fd.get('safetyVerificationRequired') === 'on',
                    autoGeneratePreventive: fd.get('autoGeneratePreventive') === 'on',
                    preventiveHorizonDays: Number(formValue(fd, 'preventiveHorizonDays')),
                    notes: nullable(formValue(fd, 'notes')),
                  },
                  event.currentTarget,
                );
              }}
            >
              <h3 className="sm:col-span-2 lg:col-span-4 font-semibold text-ink">
                {t.settings.title}
              </h3>
              <Field label={t.settings.currency} required>
                <input
                  name="currencyCode"
                  className={inputClass}
                  defaultValue={text(data.currencyCode) || 'SAR'}
                  required
                />
              </Field>
              <Field label={t.settings.requestPrefix}>
                <input
                  name="requestPrefix"
                  className={inputClass}
                  defaultValue={text(data.requestPrefix) || 'MREQ'}
                />
              </Field>
              <Field label={t.settings.workOrderPrefix}>
                <input
                  name="workOrderPrefix"
                  className={inputClass}
                  defaultValue={text(data.workOrderPrefix) || 'MWO'}
                />
              </Field>
              <Field label={t.settings.planPrefix}>
                <input
                  name="planPrefix"
                  className={inputClass}
                  defaultValue={text(data.planPrefix) || 'PMP'}
                />
              </Field>
              <Field label={t.settings.inspectionPrefix}>
                <input
                  name="inspectionPrefix"
                  className={inputClass}
                  defaultValue={text(data.inspectionPrefix) || 'INS'}
                />
              </Field>
              <Field label={t.settings.contractPrefix}>
                <input
                  name="contractPrefix"
                  className={inputClass}
                  defaultValue={text(data.contractPrefix) || 'MCON'}
                />
              </Field>
              <Field label={t.settings.defaultResponseHours}>
                <input
                  name="defaultResponseHours"
                  type="number"
                  min="1"
                  className={inputClass}
                  defaultValue={text(data.defaultResponseHours) || '24'}
                />
              </Field>
              <Field label={t.settings.defaultCompletionDays}>
                <input
                  name="defaultCompletionDays"
                  type="number"
                  min="1"
                  className={inputClass}
                  defaultValue={text(data.defaultCompletionDays) || '3'}
                />
              </Field>
              <Field label={t.settings.preventiveHorizonDays}>
                <input
                  name="preventiveHorizonDays"
                  type="number"
                  min="0"
                  className={inputClass}
                  defaultValue={text(data.preventiveHorizonDays) || '7'}
                />
              </Field>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="requireSeparateApprover"
                  defaultChecked={data.requireSeparateApprover !== false}
                />{' '}
                {t.settings.requireSeparateApprover}
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="allowSelfApproval"
                  defaultChecked={data.allowSelfApproval === true}
                />{' '}
                {t.settings.allowSelfApproval}
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="safetyVerificationRequired"
                  defaultChecked={data.safetyVerificationRequired !== false}
                />{' '}
                {t.settings.safetyVerificationRequired}
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="autoGeneratePreventive"
                  defaultChecked={data.autoGeneratePreventive !== false}
                />{' '}
                {t.settings.autoGeneratePreventive}
              </label>
              <Field label={t.common.notes}>
                <input name="notes" className={inputClass} defaultValue={text(data.notes)} />
              </Field>
              <div className="sm:col-span-2 lg:col-span-4">
                <button type="submit" className={buttonClass} disabled={busy}>
                  {t.common.save}
                </button>
              </div>
            </form>
          ) : null}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-ink/10 bg-white p-4">
              <h3 className="font-semibold text-ink">{t.settings.facilityTypes}</h3>
              <div className="mt-2">
                <Table
                  headers={[t.common.code, t.common.nameEn, t.common.type]}
                  rows={rows.map((row) => [text(row.code), text(row.nameEn), text(row.category)])}
                />
              </div>
              {permissions.settingsManage ? (
                <form
                  className="mt-3 grid gap-2 sm:grid-cols-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const fd = new FormData(event.currentTarget);
                    void post(
                      '/facility-types',
                      {
                        code: formValue(fd, 'code').toUpperCase(),
                        nameEn: formValue(fd, 'nameEn'),
                        nameAr: formValue(fd, 'nameAr'),
                        category: formValue(fd, 'category'),
                      },
                      event.currentTarget,
                    );
                  }}
                >
                  <Field label={t.common.code} required>
                    <input name="code" className={inputClass} required />
                  </Field>
                  <Field label={t.common.type}>
                    <select name="category" className={inputClass}>
                      {FACILITY_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {type}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label={t.common.nameEn} required>
                    <input name="nameEn" className={inputClass} required />
                  </Field>
                  <Field label={t.common.nameAr} required>
                    <input name="nameAr" className={inputClass} required />
                  </Field>
                  <div className="sm:col-span-2">
                    <button type="submit" className={secondaryButtonClass} disabled={busy}>
                      {t.settings.createFacilityType}
                    </button>
                  </div>
                </form>
              ) : null}
            </div>
            <div className="rounded-xl border border-ink/10 bg-white p-4">
              <h3 className="font-semibold text-ink">{t.settings.categories}</h3>
              <div className="mt-2">
                <Table
                  headers={[t.common.code, t.common.nameEn, t.settings.safetyCritical]}
                  rows={options.categories.map((category) => [
                    text(category.code),
                    label(category, locale),
                    '—',
                  ])}
                />
              </div>
              {permissions.settingsManage ? (
                <form
                  className="mt-3 grid gap-2 sm:grid-cols-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const fd = new FormData(event.currentTarget);
                    void post(
                      '/categories',
                      {
                        code: formValue(fd, 'code').toUpperCase(),
                        nameEn: formValue(fd, 'nameEn'),
                        nameAr: formValue(fd, 'nameAr'),
                        isSafetyCritical: fd.get('isSafetyCritical') === 'on',
                      },
                      event.currentTarget,
                    );
                  }}
                >
                  <Field label={t.common.code} required>
                    <input name="code" className={inputClass} required />
                  </Field>
                  <Field label={t.common.nameEn} required>
                    <input name="nameEn" className={inputClass} required />
                  </Field>
                  <Field label={t.common.nameAr} required>
                    <input name="nameAr" className={inputClass} required />
                  </Field>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="isSafetyCritical" /> {t.settings.safetyCritical}
                  </label>
                  <div className="sm:col-span-2">
                    <button type="submit" className={secondaryButtonClass} disabled={busy}>
                      {t.settings.createCategory}
                    </button>
                  </div>
                </form>
              ) : null}
            </div>
          </div>
          <div className="rounded-xl border border-ink/10 bg-white p-4">
            <h3 className="font-semibold text-ink">{t.settings.priorities}</h3>
            <div className="mt-2">
              <Table
                headers={[
                  t.common.code,
                  t.common.nameEn,
                  t.settings.level,
                  t.settings.responseHours,
                ]}
                rows={options.priorities.map((priority) => [
                  text(priority.code),
                  label(priority, locale),
                  text((priority as unknown as Row).level),
                  text((priority as unknown as Row).responseHours),
                ])}
              />
            </div>
            {permissions.settingsManage ? (
              <form
                className="mt-3 grid gap-2 sm:grid-cols-5"
                onSubmit={(event) => {
                  event.preventDefault();
                  const fd = new FormData(event.currentTarget);
                  void post(
                    '/priorities',
                    {
                      code: formValue(fd, 'code').toUpperCase(),
                      nameEn: formValue(fd, 'nameEn'),
                      nameAr: formValue(fd, 'nameAr'),
                      level: Number(formValue(fd, 'level')),
                      responseHours: formValue(fd, 'responseHours')
                        ? Number(formValue(fd, 'responseHours'))
                        : null,
                    },
                    event.currentTarget,
                  );
                }}
              >
                <Field label={t.common.code} required>
                  <input name="code" className={inputClass} required />
                </Field>
                <Field label={t.common.nameEn} required>
                  <input name="nameEn" className={inputClass} required />
                </Field>
                <Field label={t.common.nameAr} required>
                  <input name="nameAr" className={inputClass} required />
                </Field>
                <Field label={t.settings.level} required>
                  <input
                    name="level"
                    type="number"
                    min="1"
                    max="9"
                    className={inputClass}
                    required
                  />
                </Field>
                <Field label={t.settings.responseHours}>
                  <input name="responseHours" type="number" min="1" className={inputClass} />
                </Field>
                <div className="sm:col-span-5">
                  <button type="submit" className={secondaryButtonClass} disabled={busy}>
                    {t.settings.createPriority}
                  </button>
                </div>
              </form>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}
