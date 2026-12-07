'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Dictionary } from '@sms/i18n';

type Locale = 'en' | 'ar';
type Row = Record<string, unknown>;
type Option = {
  id: string;
  code?: string;
  nameEn?: string;
  nameAr?: string | null;
  branchId?: string;
  employeeNumber?: string;
  vehicleNumber?: string;
  registrationPlate?: string;
};

export type ProcurementPermissions = {
  dashboardView: boolean;
  settingsManage: boolean;
  supplierView: boolean;
  supplierManage: boolean;
  requisitionView: boolean;
  requisitionCreate: boolean;
  requisitionApprove: boolean;
  quotationView: boolean;
  quotationManage: boolean;
  quotationSelect: boolean;
  purchaseOrderView: boolean;
  purchaseOrderCreate: boolean;
  purchaseOrderApprove: boolean;
  receiptView: boolean;
  receiptPost: boolean;
  receiptException: boolean;
  itemView: boolean;
  itemManage: boolean;
  warehouseView: boolean;
  warehouseManage: boolean;
  stockView: boolean;
  issueView: boolean;
  issueCreate: boolean;
  issueApprove: boolean;
  transferView: boolean;
  transferManage: boolean;
  adjustmentView: boolean;
  adjustmentManage: boolean;
  stocktakeView: boolean;
  stocktakeManage: boolean;
  stocktakeApprove: boolean;
  valuationView: boolean;
  reportView: boolean;
  reportExport: boolean;
  assetsView: boolean;
  assetsManage: boolean;
  assetsAssign: boolean;
  assetsMaintain: boolean;
  assetsAudit: boolean;
  assetsDispose: boolean;
  assetReportView: boolean;
  assetReportExport: boolean;
};

export type ProcurementOptions = {
  currencyCode: string;
  branches: Option[];
  employees: Option[];
  departments: Option[];
  categories: Option[];
  units: Option[];
  warehouses: Option[];
  items: Option[];
  suppliers: Option[];
  assetCategories: Option[];
  vehicles: Option[];
};

const BASE = '/api/v1/admin/procurement';

function label(row: Option | undefined, locale: Locale): string {
  if (!row) return '';
  return locale === 'ar'
    ? (row.nameAr ?? row.nameEn ?? row.vehicleNumber ?? '')
    : (row.nameEn ?? row.vehicleNumber ?? '');
}

function money(value: unknown): string {
  return typeof value === 'number' ? value.toLocaleString() : String(value ?? '');
}

function date(value: unknown): string {
  if (!value) return '';
  return new Date(String(value)).toISOString().slice(0, 10);
}

function text(value: unknown): string {
  return value === null || value === undefined ? '' : String(value);
}

function Field({
  label: fieldLabel,
  children,
  required,
}: {
  label: string;
  children: React.ReactNode;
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

function Table({ headers, rows }: { headers: string[]; rows: Array<Array<React.ReactNode>> }) {
  if (rows.length === 0) return <p className="text-sm text-ink/60">—</p>;
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-left text-sm">
        <thead className="border-b border-ink/10 text-xs uppercase tracking-wide text-ink/50">
          <tr>
            {headers.map((header) => (
              <th key={header} className="px-2 py-2">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-ink/5">
          {rows.map((row, index) => (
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
  );
}

export function ProcurementAdminShell({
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
  options: ProcurementOptions;
  csrfToken: string;
  permissions: ProcurementPermissions;
  initialTab: string;
  dashboard?: Record<string, unknown>;
}) {
  const t = dictionary.admin.procurement;
  const [tab, setTab] = useState(initialTab);
  const [branchId, setBranchId] = useState(options.branches[0]?.id ?? '');
  const [data, setData] = useState<Record<string, unknown>>({});
  const [rows, setRows] = useState<Row[]>([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const endpoints = useMemo<Record<string, string>>(
    () => ({
      overview: 'overview',
      settings: 'settings',
      suppliers: 'suppliers',
      items: 'items',
      warehouses: 'warehouses',
      requisitions: 'requisitions',
      quotations: 'quotations',
      purchaseOrders: 'purchase-orders',
      receipts: 'receipts',
      stock: 'stock',
      issues: 'issues',
      transfers: 'transfers',
      adjustments: 'adjustments',
      stockCounts: 'stock-counts',
      assets: 'assets',
      reports: 'reports',
    }),
    [],
  );

  const load = useCallback(
    async (nextTab: string) => {
      setBusy(true);
      setError('');
      setMessage('');
      try {
        const path = endpoints[nextTab] ?? nextTab;
        const query =
          branchId && path !== 'settings' ? `?branchId=${encodeURIComponent(branchId)}` : '';
        const response = await fetch(`${BASE}/${path}${query}`, { cache: 'no-store' });
        const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
        if (!response.ok) throw new Error(String(body.message ?? body.error ?? t.common.error));
        setData(body);
        const candidate =
          body.suppliers ??
          body.items ??
          body.warehouses ??
          body.requisitions ??
          body.purchaseOrders ??
          body.receipts ??
          body.stocks ??
          body.issues ??
          body.transfers ??
          body.adjustments ??
          body.sessions ??
          body.assets ??
          body.categories ??
          body.units ??
          body.maintenance ??
          body.audits ??
          body.disposals;
        setRows(Array.isArray(candidate) ? (candidate as Row[]) : []);
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : t.common.error);
        setRows([]);
      } finally {
        setBusy(false);
      }
    },
    [branchId, endpoints, t.common.error],
  );

  useEffect(() => {
    void load(tab);
  }, [tab, load]);

  async function send(path: string, method: 'POST' | 'PUT', body: Record<string, unknown>) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch(`${BASE}/${path}`, {
        method,
        headers: { 'content-type': 'application/json', 'x-csrf-token': csrfToken },
        body: JSON.stringify(body),
      });
      const result = (await response.json().catch(() => ({}))) as Record<string, unknown>;
      if (!response.ok) throw new Error(String(result.message ?? result.error ?? t.common.error));
      setMessage(t.common.saved);
      await load(tab);
      return result;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t.common.error);
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function runReport(report: string) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch(
        `${BASE}/reports?report=${encodeURIComponent(report)}&branchId=${encodeURIComponent(branchId)}`,
        { cache: 'no-store' },
      );
      const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
      if (!response.ok) throw new Error(String(body.message ?? body.error ?? t.common.error));
      setData(body);
      setRows(Array.isArray(body.rows) ? (body.rows as Row[]) : []);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t.common.error);
    } finally {
      setBusy(false);
    }
  }

  const tabLabels: Array<[string, string]> = [
    ['overview', t.nav.overview],
    ['settings', t.tabs.settings],
    ['suppliers', t.tabs.suppliers],
    ['items', t.tabs.items],
    ['warehouses', t.tabs.warehouses],
    ['requisitions', t.tabs.requisitions],
    ['purchaseOrders', t.tabs.purchaseOrders],
    ['receipts', t.tabs.receipts],
    ['stock', t.tabs.stock],
    ['issues', t.tabs.issues],
    ['transfers', t.tabs.transfers],
    ['adjustments', t.tabs.adjustments],
    ['stockCounts', t.tabs.stockCounts],
    ['assets', t.tabs.assets],
    ['reports', t.tabs.reports],
  ];

  return (
    <section className="space-y-5">
      <div>
        <h2 className="text-2xl font-semibold text-ink">{t.title}</h2>
        <p className="mt-1 max-w-3xl text-sm text-ink/60">{t.subtitle}</p>
      </div>
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-ink/10 bg-white p-4">
        <Field label={t.common.branch}>
          <select
            className={inputClass}
            value={branchId}
            onChange={(event) => setBranchId(event.target.value)}
          >
            {options.branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {label(branch, locale)}
              </option>
            ))}
          </select>
        </Field>
        <button
          type="button"
          className={secondaryButtonClass}
          disabled={busy}
          onClick={() => void load(tab)}
        >
          {t.common.refresh}
        </button>
        {busy ? <span className="text-sm text-ink/50">{t.common.loading}</span> : null}
        {message ? <span className="text-sm text-emerald-700">{message}</span> : null}
        {error ? <span className="text-sm text-rose-700">{error}</span> : null}
      </div>
      <div className="flex flex-wrap gap-2">
        {tabLabels.map(([key, tabLabel]) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setTab(key);
            }}
            className={key === tab ? buttonClass : secondaryButtonClass}
          >
            {tabLabel}
          </button>
        ))}
      </div>
      <div className="rounded-xl border border-ink/10 bg-white p-5">
        {tab === 'overview' ? <Overview dashboard={dashboard ?? data} t={t} /> : null}
        {tab === 'settings' && permissions.settingsManage ? (
          <SettingsPanel
            t={t}
            options={options}
            branchId={branchId}
            settings={data}
            busy={busy}
            onSave={(body) => send('settings', 'POST', body)}
          />
        ) : null}
        {tab === 'suppliers' ? (
          <SuppliersPanel
            t={t}
            rows={rows}
            options={options}
            permissions={permissions}
            busy={busy}
            onCreate={(body) => send('suppliers', 'POST', { ...body, branchId })}
          />
        ) : null}
        {tab === 'items' ? (
          <ItemsPanel
            t={t}
            locale={locale}
            rows={rows}
            options={options}
            permissions={permissions}
            busy={busy}
            onCreate={(body) => send('items', 'POST', body)}
            onCategory={(body) => send('categories', 'POST', body)}
            onUnit={(body) => send('units', 'POST', body)}
          />
        ) : null}
        {tab === 'warehouses' ? (
          <WarehousesPanel
            t={t}
            locale={locale}
            rows={rows}
            options={options}
            permissions={permissions}
            busy={busy}
            onCreate={(body) => send('warehouses', 'POST', { ...body, branchId })}
            onLocation={(id, body) => send(`warehouses/${id}/locations`, 'POST', body)}
          />
        ) : null}
        {tab === 'requisitions' ? (
          <RequisitionsPanel
            t={t}
            locale={locale}
            rows={rows}
            options={options}
            permissions={permissions}
            busy={busy}
            branchId={branchId}
            onCreate={(body) => send('requisitions', 'POST', { ...body, branchId })}
            onAction={(id, action) => send(`requisitions/${id}/actions`, 'POST', action)}
          />
        ) : null}
        {tab === 'purchaseOrders' ? (
          <PurchaseOrdersPanel
            t={t}
            locale={locale}
            rows={rows}
            options={options}
            permissions={permissions}
            busy={busy}
            branchId={branchId}
            onCreate={(body) => send('purchase-orders', 'POST', { ...body, branchId })}
            onAction={(id, action) => send(`purchase-orders/${id}/actions`, 'POST', action)}
          />
        ) : null}
        {tab === 'receipts' ? (
          <ReceiptsPanel
            t={t}
            locale={locale}
            rows={rows}
            options={options}
            permissions={permissions}
            busy={busy}
            branchId={branchId}
            onCreate={(body) => send('receipts', 'POST', { ...body, branchId })}
            onPost={(id) => send(`receipts/${id}/post`, 'POST', {})}
          />
        ) : null}
        {tab === 'stock' ? (
          <StockPanel t={t} locale={locale} stocks={rows} data={data} permissions={permissions} />
        ) : null}
        {tab === 'issues' ? (
          <IssuesPanel
            t={t}
            locale={locale}
            rows={rows}
            options={options}
            permissions={permissions}
            busy={busy}
            branchId={branchId}
            onCreate={(body) => send('issues', 'POST', { ...body, branchId })}
            onAction={(id, action) => send(`issues/${id}/actions`, 'POST', action)}
          />
        ) : null}
        {tab === 'transfers' ? (
          <TransfersPanel
            t={t}
            locale={locale}
            rows={rows}
            options={options}
            permissions={permissions}
            busy={busy}
            branchId={branchId}
            onCreate={(body) => send('transfers', 'POST', { ...body, branchId })}
            onAction={(id, action) => send(`transfers/${id}/actions`, 'POST', action)}
          />
        ) : null}
        {tab === 'adjustments' ? (
          <AdjustmentsPanel
            t={t}
            locale={locale}
            rows={rows}
            options={options}
            permissions={permissions}
            busy={busy}
            branchId={branchId}
            onCreate={(body) => send('adjustments', 'POST', { ...body, branchId })}
            onAction={(id, action) => send(`adjustments/${id}/actions`, 'POST', action)}
          />
        ) : null}
        {tab === 'stockCounts' ? (
          <StockCountsPanel
            t={t}
            locale={locale}
            rows={rows}
            options={options}
            permissions={permissions}
            busy={busy}
            branchId={branchId}
            onCreate={(body) => send('stock-counts', 'POST', { ...body, branchId })}
            onAction={(id, action) => send(`stock-counts/${id}/actions`, 'POST', action)}
          />
        ) : null}
        {tab === 'assets' ? (
          <AssetsPanel
            t={t}
            locale={locale}
            rows={rows}
            options={options}
            permissions={permissions}
            busy={busy}
            branchId={branchId}
            onCreate={(body) => send('assets', 'POST', { ...body, branchId })}
            onCategory={(body) => send('asset-categories', 'POST', body)}
            onAssign={(id, body) => send(`assets/${id}/assign`, 'POST', body)}
            onMaintenance={(id, body) => send(`assets/${id}/maintenance`, 'POST', body)}
            onDispose={(id, body) => send(`assets/${id}/disposals`, 'POST', body)}
          />
        ) : null}
        {tab === 'reports' ? (
          <ReportsPanel
            t={t}
            locale={locale}
            rows={rows}
            data={data}
            permissions={permissions}
            branchId={branchId}
            onRun={(report) => runReport(report)}
          />
        ) : null}
      </div>
    </section>
  );
}

type Labels = Dictionary['admin']['procurement'];

function Overview({ dashboard, t }: { dashboard: Record<string, unknown>; t: Labels }) {
  const cards: Array<[string, unknown]> = [
    [t.dashboard.suppliers, dashboard.suppliers],
    [t.dashboard.items, dashboard.items],
    [t.dashboard.warehouses, dashboard.warehouses],
    [t.dashboard.lowStock, dashboard.lowStock],
    [t.dashboard.stockValue, dashboard.stockValueMinor],
    [t.dashboard.pendingRequisitions, dashboard.pendingRequisitions],
    [t.dashboard.openPurchaseOrders, dashboard.openPurchaseOrders],
    [t.dashboard.draftReceipts, dashboard.draftReceipts],
    [t.dashboard.openIssues, dashboard.openIssues],
    [t.dashboard.activeAssets, dashboard.activeAssets],
    [t.dashboard.maintenanceDue, dashboard.maintenanceDue],
  ];
  return (
    <div>
      <h3 className="text-lg font-semibold text-ink">{t.dashboard.title}</h3>
      <p className="mt-1 text-sm text-ink/60">{t.dashboard.subtitle}</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map(([cardLabel, value]) => (
          <div key={cardLabel} className="rounded-xl border border-ink/10 bg-surface p-4">
            <p className="text-xs uppercase tracking-wide text-ink/50">{cardLabel}</p>
            <p className="mt-2 text-2xl font-semibold text-ink">{money(value ?? 0)}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function SettingsPanel({
  t,
  options,
  branchId,
  settings,
  busy,
  onSave,
}: {
  t: Labels;
  options: ProcurementOptions;
  branchId: string;
  settings: Record<string, unknown>;
  busy: boolean;
  onSave: (body: Record<string, unknown>) => Promise<unknown>;
}) {
  const [form, setForm] = useState<Record<string, string | boolean>>({
    currencyCode: String(settings.currencyCode ?? ''),
  });
  useEffect(() => {
    setForm({ currencyCode: String(settings.currencyCode ?? '') });
  }, [settings.currencyCode]);
  const value = (key: string) => String(form[key] ?? settings[key] ?? '');
  const checked = (key: string) => Boolean(form[key] ?? settings[key] ?? false);
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        void onSave({ ...form, branchId });
      }}
    >
      <h3 className="text-lg font-semibold text-ink">{t.settings.title}</h3>
      <p className="text-sm text-ink/60">{t.settings.subtitle}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t.settings.currency} required>
          <input
            className={inputClass}
            value={String(form.currencyCode ?? settings.currencyCode ?? '')}
            onChange={(event) =>
              setForm({ ...form, currencyCode: event.target.value.toUpperCase() })
            }
          />
        </Field>
        <Field label={t.settings.maxRequisition}>
          <input
            type="number"
            min={0}
            className={inputClass}
            value={value('maxRequisitionValueMinor')}
            onChange={(event) => setForm({ ...form, maxRequisitionValueMinor: event.target.value })}
          />
        </Field>
        <Field label={t.settings.maxPurchaseOrder}>
          <input
            type="number"
            min={0}
            className={inputClass}
            value={value('maxPurchaseOrderValueMinor')}
            onChange={(event) =>
              setForm({ ...form, maxPurchaseOrderValueMinor: event.target.value })
            }
          />
        </Field>
        <Field label={t.common.notes}>
          <input
            className={inputClass}
            value={value('notes')}
            onChange={(event) => setForm({ ...form, notes: event.target.value })}
          />
        </Field>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {(
          [
            ['requireSeparateApprover', t.settings.requireSeparateApprover],
            ['allowPartialReceipts', t.settings.allowPartialReceipts],
            ['allowExcessReceipts', t.settings.allowExcessReceipts],
            ['allowNegativeStock', t.settings.allowNegativeStock],
          ] as Array<[string, string]>
        ).map(([key, keyLabel]) => (
          <label key={key} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={checked(key)}
              onChange={(event) => setForm({ ...form, [key]: event.target.checked })}
            />
            {keyLabel}
          </label>
        ))}
      </div>
      <button type="submit" className={buttonClass} disabled={busy || !options.branches.length}>
        {busy ? t.common.saving : t.common.save}
      </button>
    </form>
  );
}

function SuppliersPanel({
  t,
  rows,
  permissions,
  busy,
  onCreate,
}: {
  t: Labels;
  rows: Row[];
  options: ProcurementOptions;
  permissions: ProcurementPermissions;
  busy: boolean;
  onCreate: (body: Record<string, unknown>) => Promise<unknown>;
}) {
  const [form, setForm] = useState<Record<string, string>>({ code: '', nameEn: '', nameAr: '' });
  return (
    <div className="space-y-5">
      <h3 className="text-lg font-semibold text-ink">{t.suppliers.title}</h3>
      <Table
        headers={[
          t.common.code,
          t.common.nameEn,
          t.common.nameAr,
          t.suppliers.contact,
          t.suppliers.phone,
          t.common.status,
        ]}
        rows={rows.map((row) => [
          text(row.code),
          text(row.nameEn),
          text(row.nameAr),
          text(row.contactPerson),
          text(row.phone),
          text(row.isActive ? t.common.active : t.common.inactive),
        ])}
      />
      {permissions.supplierManage ? (
        <form
          className="grid gap-3 rounded-lg bg-surface p-4 sm:grid-cols-3"
          onSubmit={(event) => {
            event.preventDefault();
            void onCreate(form).then(() => setForm({ code: '', nameEn: '', nameAr: '' }));
          }}
        >
          <Field label={t.common.code} required>
            <input
              className={inputClass}
              value={form.code}
              onChange={(event) => setForm({ ...form, code: event.target.value.toUpperCase() })}
            />
          </Field>
          <Field label={t.common.nameEn} required>
            <input
              className={inputClass}
              value={form.nameEn}
              onChange={(event) => setForm({ ...form, nameEn: event.target.value })}
            />
          </Field>
          <Field label={t.common.nameAr} required>
            <input
              className={inputClass}
              value={form.nameAr}
              onChange={(event) => setForm({ ...form, nameAr: event.target.value })}
            />
          </Field>
          <Field label={t.suppliers.contact}>
            <input
              className={inputClass}
              value={form.contactPerson ?? ''}
              onChange={(event) => setForm({ ...form, contactPerson: event.target.value })}
            />
          </Field>
          <Field label={t.suppliers.phone}>
            <input
              className={inputClass}
              value={form.phone ?? ''}
              onChange={(event) => setForm({ ...form, phone: event.target.value })}
            />
          </Field>
          <Field label={t.suppliers.email}>
            <input
              type="email"
              className={inputClass}
              value={form.email ?? ''}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
            />
          </Field>
          <div className="sm:col-span-3">
            <button type="submit" className={buttonClass} disabled={busy}>
              {t.suppliers.create}
            </button>
          </div>
        </form>
      ) : null}
    </div>
  );
}

function ItemsPanel({
  t,
  rows,
  options,
  permissions,
  busy,
  onCreate,
  onCategory,
  onUnit,
}: {
  t: Labels;
  locale: Locale;
  rows: Row[];
  options: ProcurementOptions;
  permissions: ProcurementPermissions;
  busy: boolean;
  onCreate: (body: Record<string, unknown>) => Promise<unknown>;
  onCategory: (body: Record<string, unknown>) => Promise<unknown>;
  onUnit: (body: Record<string, unknown>) => Promise<unknown>;
}) {
  const [form, setForm] = useState<Record<string, string>>({
    code: '',
    nameEn: '',
    nameAr: '',
    categoryId: options.categories[0]?.id ?? '',
    unitId: options.units[0]?.id ?? '',
  });
  const [category, setCategory] = useState({ code: '', nameEn: '', nameAr: '' });
  const [unit, setUnit] = useState({ code: '', nameEn: '', nameAr: '' });
  return (
    <div className="space-y-5">
      <h3 className="text-lg font-semibold text-ink">{t.items.title}</h3>
      <Table
        headers={[
          t.common.code,
          t.common.nameEn,
          t.items.category,
          t.items.unit,
          t.items.reorderLevel,
          t.common.status,
        ]}
        rows={rows.map((row) => {
          const categoryRow = row.category as Row | undefined;
          const unitRow = row.unit as Row | undefined;
          return [
            text(row.code),
            text(row.nameEn),
            text(categoryRow?.nameEn),
            text(unitRow?.code),
            text(row.reorderLevel),
            text(row.isActive ? t.common.active : t.common.inactive),
          ];
        })}
      />
      {permissions.itemManage ? (
        <div className="space-y-4">
          <form
            className="grid gap-3 rounded-lg bg-surface p-4 sm:grid-cols-4"
            onSubmit={(event) => {
              event.preventDefault();
              void onCreate({ ...form, reorderLevel: Number(form.reorderLevel ?? 0) }).then(() =>
                setForm({ ...form, code: '', nameEn: '', nameAr: '' }),
              );
            }}
          >
            <Field label={t.common.code} required>
              <input
                className={inputClass}
                value={form.code}
                onChange={(event) => setForm({ ...form, code: event.target.value.toUpperCase() })}
              />
            </Field>
            <Field label={t.common.nameEn} required>
              <input
                className={inputClass}
                value={form.nameEn}
                onChange={(event) => setForm({ ...form, nameEn: event.target.value })}
              />
            </Field>
            <Field label={t.common.nameAr} required>
              <input
                className={inputClass}
                value={form.nameAr}
                onChange={(event) => setForm({ ...form, nameAr: event.target.value })}
              />
            </Field>
            <Field label={t.items.reorderLevel}>
              <input
                type="number"
                min={0}
                className={inputClass}
                value={form.reorderLevel ?? '0'}
                onChange={(event) => setForm({ ...form, reorderLevel: event.target.value })}
              />
            </Field>
            <Field label={t.items.category} required>
              <select
                className={inputClass}
                value={form.categoryId}
                onChange={(event) => setForm({ ...form, categoryId: event.target.value })}
              >
                {options.categories.map((item) => (
                  <option key={item.id} value={item.id}>
                    {label(item, 'en')}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t.items.unit} required>
              <select
                className={inputClass}
                value={form.unitId}
                onChange={(event) => setForm({ ...form, unitId: event.target.value })}
              >
                {options.units.map((item) => (
                  <option key={item.id} value={item.id}>
                    {label(item, 'en')}
                  </option>
                ))}
              </select>
            </Field>
            <div className="sm:col-span-4">
              <button type="submit" className={buttonClass} disabled={busy}>
                {t.items.create}
              </button>
            </div>
          </form>
          <div className="grid gap-4 sm:grid-cols-2">
            <form
              className="grid gap-2 rounded-lg border border-ink/10 p-4"
              onSubmit={(event) => {
                event.preventDefault();
                void onCategory(category).then(() =>
                  setCategory({ code: '', nameEn: '', nameAr: '' }),
                );
              }}
            >
              <p className="font-medium text-ink">{t.items.createCategory}</p>
              <input
                className={inputClass}
                placeholder={t.common.code}
                value={category.code}
                onChange={(event) =>
                  setCategory({ ...category, code: event.target.value.toUpperCase() })
                }
              />
              <input
                className={inputClass}
                placeholder={t.common.nameEn}
                value={category.nameEn}
                onChange={(event) => setCategory({ ...category, nameEn: event.target.value })}
              />
              <input
                className={inputClass}
                placeholder={t.common.nameAr}
                value={category.nameAr}
                onChange={(event) => setCategory({ ...category, nameAr: event.target.value })}
              />
              <button type="submit" className={secondaryButtonClass} disabled={busy}>
                {t.common.add}
              </button>
            </form>
            <form
              className="grid gap-2 rounded-lg border border-ink/10 p-4"
              onSubmit={(event) => {
                event.preventDefault();
                void onUnit(unit).then(() => setUnit({ code: '', nameEn: '', nameAr: '' }));
              }}
            >
              <p className="font-medium text-ink">{t.items.createUnit}</p>
              <input
                className={inputClass}
                placeholder={t.common.code}
                value={unit.code}
                onChange={(event) => setUnit({ ...unit, code: event.target.value.toUpperCase() })}
              />
              <input
                className={inputClass}
                placeholder={t.common.nameEn}
                value={unit.nameEn}
                onChange={(event) => setUnit({ ...unit, nameEn: event.target.value })}
              />
              <input
                className={inputClass}
                placeholder={t.common.nameAr}
                value={unit.nameAr}
                onChange={(event) => setUnit({ ...unit, nameAr: event.target.value })}
              />
              <button type="submit" className={secondaryButtonClass} disabled={busy}>
                {t.common.add}
              </button>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function WarehousesPanel({
  t,
  rows,
  options,
  permissions,
  busy,
  onCreate,
  onLocation,
}: {
  t: Labels;
  locale: Locale;
  rows: Row[];
  options: ProcurementOptions;
  permissions: ProcurementPermissions;
  busy: boolean;
  onCreate: (body: Record<string, unknown>) => Promise<unknown>;
  onLocation: (id: string, body: Record<string, unknown>) => Promise<unknown>;
}) {
  const [form, setForm] = useState<Record<string, string>>({
    code: '',
    nameEn: '',
    nameAr: '',
    location: '',
    responsibleEmployeeId: '',
  });
  const [location, setLocation] = useState<Record<string, string>>({
    warehouseId: '',
    code: '',
    nameEn: '',
    nameAr: '',
  });
  return (
    <div className="space-y-5">
      <h3 className="text-lg font-semibold text-ink">{t.warehouses.title}</h3>
      <Table
        headers={[
          t.common.code,
          t.common.nameEn,
          t.warehouses.location,
          t.warehouses.responsible,
          t.common.status,
        ]}
        rows={rows.map((row) => {
          const employee = row.responsibleEmployee as Row | undefined;
          return [
            text(row.code),
            text(row.nameEn),
            text(row.location),
            text(employee?.nameEn),
            text(row.status),
          ];
        })}
      />
      {permissions.warehouseManage ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <form
            className="grid gap-2 rounded-lg bg-surface p-4"
            onSubmit={(event) => {
              event.preventDefault();
              void onCreate({
                ...form,
                responsibleEmployeeId: form.responsibleEmployeeId || null,
              }).then(() =>
                setForm({
                  code: '',
                  nameEn: '',
                  nameAr: '',
                  location: '',
                  responsibleEmployeeId: '',
                }),
              );
            }}
          >
            <p className="font-medium text-ink">{t.warehouses.create}</p>
            <input
              className={inputClass}
              placeholder={t.common.code}
              value={form.code}
              onChange={(event) => setForm({ ...form, code: event.target.value.toUpperCase() })}
            />
            <input
              className={inputClass}
              placeholder={t.common.nameEn}
              value={form.nameEn}
              onChange={(event) => setForm({ ...form, nameEn: event.target.value })}
            />
            <input
              className={inputClass}
              placeholder={t.common.nameAr}
              value={form.nameAr}
              onChange={(event) => setForm({ ...form, nameAr: event.target.value })}
            />
            <input
              className={inputClass}
              placeholder={t.warehouses.location}
              value={form.location}
              onChange={(event) => setForm({ ...form, location: event.target.value })}
            />
            <select
              className={inputClass}
              value={form.responsibleEmployeeId}
              onChange={(event) => setForm({ ...form, responsibleEmployeeId: event.target.value })}
            >
              <option value="">{t.common.select}</option>
              {options.employees.map((employee) => (
                <option key={employee.id} value={employee.id}>
                  {employee.employeeNumber} — {label(employee, 'en')}
                </option>
              ))}
            </select>
            <button type="submit" className={buttonClass} disabled={busy}>
              {t.common.create}
            </button>
          </form>
          <form
            className="grid gap-2 rounded-lg border border-ink/10 p-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (location.warehouseId)
                void onLocation(location.warehouseId, {
                  code: location.code,
                  nameEn: location.nameEn,
                  nameAr: location.nameAr,
                }).then(() => setLocation({ warehouseId: '', code: '', nameEn: '', nameAr: '' }));
            }}
          >
            <p className="font-medium text-ink">{t.warehouses.addLocation}</p>
            <select
              className={inputClass}
              value={location.warehouseId}
              onChange={(event) => setLocation({ ...location, warehouseId: event.target.value })}
            >
              <option value="">{t.common.select}</option>
              {options.warehouses.map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>
                  {warehouse.code} — {label(warehouse, 'en')}
                </option>
              ))}
            </select>
            <input
              className={inputClass}
              placeholder={t.common.code}
              value={location.code}
              onChange={(event) =>
                setLocation({ ...location, code: event.target.value.toUpperCase() })
              }
            />
            <input
              className={inputClass}
              placeholder={t.common.nameEn}
              value={location.nameEn}
              onChange={(event) => setLocation({ ...location, nameEn: event.target.value })}
            />
            <input
              className={inputClass}
              placeholder={t.common.nameAr}
              value={location.nameAr}
              onChange={(event) => setLocation({ ...location, nameAr: event.target.value })}
            />
            <button type="submit" className={secondaryButtonClass} disabled={busy}>
              {t.common.add}
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}

function RequisitionsPanel({
  t,
  rows,
  options,
  permissions,
  busy,
  onCreate,
  onAction,
}: {
  t: Labels;
  locale: Locale;
  rows: Row[];
  options: ProcurementOptions;
  permissions: ProcurementPermissions;
  busy: boolean;
  branchId: string;
  onCreate: (body: Record<string, unknown>) => Promise<unknown>;
  onAction: (id: string, action: Record<string, unknown>) => Promise<unknown>;
}) {
  const [form, setForm] = useState<Record<string, string>>({
    requestingEmployeeId: options.employees[0]?.id ?? '',
    itemId: options.items[0]?.id ?? '',
    quantity: '1',
    estimatedUnitPrice: '0',
    justification: '',
    requiredDate: '',
  });
  const actions = (status: string) => {
    const map: Record<string, Array<[string, string]>> = {
      DRAFT: [
        ['SUBMIT', t.requisitions.submit],
        ['CANCEL', t.requisitions.cancel],
      ],
      SUBMITTED: [
        ['REVIEW', t.requisitions.review],
        ['APPROVE', t.requisitions.approve],
        ['RETURN', t.requisitions.return],
        ['REJECT', t.requisitions.reject],
      ],
      UNDER_REVIEW: [
        ['APPROVE', t.requisitions.approve],
        ['RETURN', t.requisitions.return],
        ['REJECT', t.requisitions.reject],
      ],
      RETURNED: [['SUBMIT', t.requisitions.submit]],
      APPROVED: [['CANCEL', t.requisitions.cancel]],
    };
    return map[status] ?? [];
  };
  return (
    <div className="space-y-5">
      <h3 className="text-lg font-semibold text-ink">{t.requisitions.title}</h3>
      <Table
        headers={[
          t.requisitions.number,
          t.requisitions.requester,
          t.requisitions.requiredDate,
          t.requisitions.estimatedTotal,
          t.common.status,
          t.common.actions,
        ]}
        rows={rows.map((row) => [
          text(row.requestNumber),
          text((row.requestingEmployee as Row | undefined)?.nameEn),
          date(row.requiredDate),
          money(row.estimatedTotalMinor),
          text(row.status),
          <div key={String(row.id)} className="flex flex-wrap gap-1">
            {actions(String(row.status)).map(([action, actionLabel]) => (
              <button
                key={action}
                type="button"
                className={secondaryButtonClass}
                disabled={busy}
                onClick={() => {
                  const reason = ['RETURN', 'REJECT'].includes(action)
                    ? (window.prompt(t.common.reason) ?? '')
                    : undefined;
                  if (reason !== undefined || !['RETURN', 'REJECT'].includes(action))
                    void onAction(String(row.id), { action, reason });
                }}
              >
                {actionLabel}
              </button>
            ))}
          </div>,
        ])}
      />
      {permissions.requisitionCreate ? (
        <form
          className="grid gap-3 rounded-lg bg-surface p-4 sm:grid-cols-3"
          onSubmit={(event) => {
            event.preventDefault();
            void onCreate({
              requestingEmployeeId: form.requestingEmployeeId,
              requestDate: new Date().toISOString(),
              requiredDate: form.requiredDate || null,
              justification: form.justification,
              priority: 'NORMAL',
              currencyCode: options.currencyCode,
              lines: [
                {
                  itemId: form.itemId,
                  quantity: Number(form.quantity),
                  estimatedUnitPrice: form.estimatedUnitPrice,
                },
              ],
            });
          }}
        >
          <p className="font-medium text-ink sm:col-span-3">{t.requisitions.create}</p>
          <Field label={t.requisitions.requester} required>
            <select
              className={inputClass}
              value={form.requestingEmployeeId}
              onChange={(event) => setForm({ ...form, requestingEmployeeId: event.target.value })}
            >
              {options.employees.map((employee) => (
                <option key={employee.id} value={employee.id}>
                  {employee.employeeNumber} — {label(employee, 'en')}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t.common.item} required>
            <select
              className={inputClass}
              value={form.itemId}
              onChange={(event) => setForm({ ...form, itemId: event.target.value })}
            >
              {options.items.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.code} — {label(item, 'en')}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t.common.quantity} required>
            <input
              type="number"
              min={1}
              className={inputClass}
              value={form.quantity}
              onChange={(event) => setForm({ ...form, quantity: event.target.value })}
            />
          </Field>
          <Field label={t.common.unitCost}>
            <input
              className={inputClass}
              value={form.estimatedUnitPrice}
              onChange={(event) => setForm({ ...form, estimatedUnitPrice: event.target.value })}
            />
          </Field>
          <Field label={t.requisitions.requiredDate}>
            <input
              type="date"
              className={inputClass}
              value={form.requiredDate}
              onChange={(event) => setForm({ ...form, requiredDate: event.target.value })}
            />
          </Field>
          <Field label={t.requisitions.justification}>
            <input
              className={inputClass}
              value={form.justification}
              onChange={(event) => setForm({ ...form, justification: event.target.value })}
            />
          </Field>
          <div className="sm:col-span-3">
            <button type="submit" className={buttonClass} disabled={busy}>
              {t.common.create}
            </button>
          </div>
        </form>
      ) : null}
    </div>
  );
}

function PurchaseOrdersPanel({
  t,
  rows,
  options,
  permissions,
  busy,
  onCreate,
  onAction,
}: {
  t: Labels;
  locale: Locale;
  rows: Row[];
  options: ProcurementOptions;
  permissions: ProcurementPermissions;
  busy: boolean;
  branchId: string;
  onCreate: (body: Record<string, unknown>) => Promise<unknown>;
  onAction: (id: string, action: Record<string, unknown>) => Promise<unknown>;
}) {
  const [form, setForm] = useState<Record<string, string>>({
    supplierId: options.suppliers[0]?.id ?? '',
    itemId: options.items[0]?.id ?? '',
    quantity: '1',
    unitPrice: '0',
    expectedDate: '',
  });
  const actions = (status: string) => {
    const map: Record<string, Array<[string, string]>> = {
      DRAFT: [
        ['SUBMIT', t.purchaseOrders.submit],
        ['CANCEL', t.purchaseOrders.cancel],
      ],
      PENDING_APPROVAL: [
        ['APPROVE', t.purchaseOrders.approve],
        ['RETURN', t.common.cancel],
      ],
      APPROVED: [
        ['SEND', t.purchaseOrders.send],
        ['CANCEL', t.purchaseOrders.cancel],
      ],
      SENT: [
        ['CLOSE', t.purchaseOrders.close],
        ['CANCEL', t.purchaseOrders.cancel],
      ],
      PARTIALLY_RECEIVED: [['CLOSE', t.purchaseOrders.close]],
      FULLY_RECEIVED: [['CLOSE', t.purchaseOrders.close]],
    };
    return map[status] ?? [];
  };
  return (
    <div className="space-y-5">
      <h3 className="text-lg font-semibold text-ink">{t.purchaseOrders.title}</h3>
      <Table
        headers={[
          t.purchaseOrders.number,
          t.common.supplier,
          t.purchaseOrders.orderDate,
          t.common.total,
          t.common.status,
          t.common.actions,
        ]}
        rows={rows.map((row) => [
          text(row.poNumber),
          text((row.supplier as Row | undefined)?.nameEn),
          date(row.orderDate),
          money(row.totalMinor),
          text(row.status),
          <div key={String(row.id)} className="flex flex-wrap gap-1">
            {actions(String(row.status)).map(([action, actionLabel]) => (
              <button
                key={action}
                type="button"
                className={secondaryButtonClass}
                disabled={busy}
                onClick={() => {
                  const reason = ['RETURN', 'CANCEL'].includes(action)
                    ? (window.prompt(t.common.reason) ?? '')
                    : undefined;
                  if (reason !== undefined || !['RETURN', 'CANCEL'].includes(action))
                    void onAction(String(row.id), { action, reason });
                }}
              >
                {actionLabel}
              </button>
            ))}
          </div>,
        ])}
      />
      {permissions.purchaseOrderCreate ? (
        <form
          className="grid gap-3 rounded-lg bg-surface p-4 sm:grid-cols-3"
          onSubmit={(event) => {
            event.preventDefault();
            void onCreate({
              supplierId: form.supplierId,
              orderDate: new Date().toISOString(),
              expectedDate: form.expectedDate || null,
              currencyCode: options.currencyCode,
              lines: [
                { itemId: form.itemId, quantity: Number(form.quantity), unitPrice: form.unitPrice },
              ],
            });
          }}
        >
          <p className="font-medium text-ink sm:col-span-3">{t.purchaseOrders.create}</p>
          <Field label={t.common.supplier} required>
            <select
              className={inputClass}
              value={form.supplierId}
              onChange={(event) => setForm({ ...form, supplierId: event.target.value })}
            >
              {options.suppliers.map((supplier) => (
                <option key={supplier.id} value={supplier.id}>
                  {supplier.code} — {label(supplier, 'en')}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t.common.item} required>
            <select
              className={inputClass}
              value={form.itemId}
              onChange={(event) => setForm({ ...form, itemId: event.target.value })}
            >
              {options.items.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.code} — {label(item, 'en')}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t.common.quantity} required>
            <input
              type="number"
              min={1}
              className={inputClass}
              value={form.quantity}
              onChange={(event) => setForm({ ...form, quantity: event.target.value })}
            />
          </Field>
          <Field label={t.common.unitCost} required>
            <input
              className={inputClass}
              value={form.unitPrice}
              onChange={(event) => setForm({ ...form, unitPrice: event.target.value })}
            />
          </Field>
          <Field label={t.purchaseOrders.expectedDate}>
            <input
              type="date"
              className={inputClass}
              value={form.expectedDate}
              onChange={(event) => setForm({ ...form, expectedDate: event.target.value })}
            />
          </Field>
          <div className="sm:col-span-3">
            <button type="submit" className={buttonClass} disabled={busy}>
              {t.common.create}
            </button>
          </div>
        </form>
      ) : null}
    </div>
  );
}

function ReceiptsPanel({
  t,
  rows,
  options,
  permissions,
  busy,
  onCreate,
  onPost,
}: {
  t: Labels;
  locale: Locale;
  rows: Row[];
  options: ProcurementOptions;
  permissions: ProcurementPermissions;
  busy: boolean;
  branchId: string;
  onCreate: (body: Record<string, unknown>) => Promise<unknown>;
  onPost: (id: string) => Promise<unknown>;
}) {
  const [form, setForm] = useState<Record<string, string>>({
    purchaseOrderId: '',
    warehouseId: options.warehouses[0]?.id ?? '',
    receivedBy: options.employees[0]?.id ?? '',
  });
  const [order, setOrder] = useState<Row | null>(null);
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!form.purchaseOrderId) {
      setOrder(null);
      return;
    }
    void fetch(`${BASE}/purchase-orders/${form.purchaseOrderId}`, { cache: 'no-store' })
      .then((response) => response.json())
      .then((body: Row) => {
        setOrder(body);
        const next: Record<string, string> = {};
        const lines = (body.lines as Row[] | undefined) ?? [];
        for (const line of lines)
          next[String(line.id)] = String(
            Number(line.orderedQuantity) - Number(line.receivedQuantity),
          );
        setQuantities(next);
      });
  }, [form.purchaseOrderId]);
  const poOptions = rows.filter((row) =>
    ['APPROVED', 'SENT', 'PARTIALLY_RECEIVED'].includes(String(row.status)),
  );
  return (
    <div className="space-y-5">
      <h3 className="text-lg font-semibold text-ink">{t.receipts.title}</h3>
      <Table
        headers={[
          t.receipts.number,
          t.purchaseOrders.number,
          t.receipts.receivedDate,
          t.common.status,
          t.common.actions,
        ]}
        rows={rows.map((row) => [
          text(row.receiptNumber),
          text((row.purchaseOrder as Row | undefined)?.poNumber),
          date(row.receivedDate),
          text(row.status),
          row.status === 'DRAFT' && permissions.receiptPost ? (
            <button
              key={String(row.id)}
              type="button"
              className={secondaryButtonClass}
              disabled={busy}
              onClick={() => void onPost(String(row.id))}
            >
              {t.receipts.post}
            </button>
          ) : null,
        ])}
      />
      {permissions.receiptPost ? (
        <form
          className="grid gap-3 rounded-lg bg-surface p-4"
          onSubmit={(event) => {
            event.preventDefault();
            const lines = ((order?.lines as Row[] | undefined) ?? [])
              .map((line) => {
                const received = Number(quantities[String(line.id)] ?? 0);
                return {
                  purchaseOrderLineId: line.id,
                  receivedQuantity: received,
                  acceptedQuantity: received,
                  rejectedQuantity: 0,
                  damagedQuantity: 0,
                };
              })
              .filter((line) => line.receivedQuantity > 0);
            void onCreate({
              purchaseOrderId: form.purchaseOrderId,
              warehouseId: form.warehouseId,
              receivedDate: new Date().toISOString(),
              receivedBy: form.receivedBy,
              lines,
            });
          }}
        >
          <p className="font-medium text-ink">{t.receipts.create}</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label={t.purchaseOrders.number} required>
              <select
                className={inputClass}
                value={form.purchaseOrderId}
                onChange={(event) => setForm({ ...form, purchaseOrderId: event.target.value })}
              >
                <option value="">{t.common.select}</option>
                {poOptions.map((po) => (
                  <option key={String(po.id)} value={String(po.id)}>
                    {text(po.poNumber)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t.common.warehouse} required>
              <select
                className={inputClass}
                value={form.warehouseId}
                onChange={(event) => setForm({ ...form, warehouseId: event.target.value })}
              >
                {options.warehouses.map((warehouse) => (
                  <option key={warehouse.id} value={warehouse.id}>
                    {warehouse.code} — {label(warehouse, 'en')}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t.receipts.receivedBy} required>
              <select
                className={inputClass}
                value={form.receivedBy}
                onChange={(event) => setForm({ ...form, receivedBy: event.target.value })}
              >
                {options.employees.map((employee) => (
                  <option key={employee.id} value={employee.id}>
                    {employee.employeeNumber} — {label(employee, 'en')}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          {order ? (
            <div className="space-y-2">
              {((order.lines as Row[] | undefined) ?? []).map((line) => (
                <div key={String(line.id)} className="flex items-center gap-2 text-sm">
                  <span className="flex-1">
                    {text((line.item as Row | undefined)?.nameEn)} — {t.receipts.ordered}:{' '}
                    {text(line.orderedQuantity)}
                  </span>
                  <input
                    type="number"
                    min={0}
                    className={inputClass + ' max-w-28'}
                    value={quantities[String(line.id)] ?? ''}
                    onChange={(event) =>
                      setQuantities({ ...quantities, [String(line.id)]: event.target.value })
                    }
                  />
                </div>
              ))}
            </div>
          ) : null}
          <button type="submit" className={buttonClass} disabled={busy || !form.purchaseOrderId}>
            {t.common.create}
          </button>
        </form>
      ) : null}
    </div>
  );
}

function StockPanel({
  t,
  stocks,
  data,
  permissions,
}: {
  t: Labels;
  locale: Locale;
  stocks: Row[];
  data: Record<string, unknown>;
  permissions: ProcurementPermissions;
}) {
  const movements = (data.movements as Row[] | undefined) ?? [];
  return (
    <div className="space-y-5">
      <h3 className="text-lg font-semibold text-ink">{t.stock.title}</h3>
      <Table
        headers={[
          t.common.item,
          t.common.warehouse,
          t.stock.onHand,
          t.stock.reserved,
          t.stock.available,
          permissions.valuationView ? t.stock.averageCost : '',
          permissions.valuationView ? t.stock.value : '',
        ]}
        rows={stocks.map((row) => [
          text((row.item as Row | undefined)?.nameEn),
          text((row.warehouse as Row | undefined)?.code),
          text(row.quantityOnHand),
          text(row.quantityReserved),
          text(Number(row.quantityOnHand) - Number(row.quantityReserved)),
          permissions.valuationView ? money(row.averageCostMinor) : '',
          permissions.valuationView ? money(row.totalValueMinor) : '',
        ])}
      />
      <h4 className="font-medium text-ink">{t.stock.movements}</h4>
      <Table
        headers={[
          t.stock.reference,
          t.stock.movementType,
          t.stock.direction,
          t.common.quantity,
          t.common.date,
        ]}
        rows={movements.map((row) => [
          text(row.reference),
          text(row.movementType),
          text(row.direction),
          text(row.quantity),
          date(row.movementDate),
        ])}
      />
    </div>
  );
}

function IssuesPanel({
  t,
  rows,
  options,
  permissions,
  busy,
  onCreate,
  onAction,
}: {
  t: Labels;
  locale: Locale;
  rows: Row[];
  options: ProcurementOptions;
  permissions: ProcurementPermissions;
  busy: boolean;
  branchId: string;
  onCreate: (body: Record<string, unknown>) => Promise<unknown>;
  onAction: (id: string, action: Record<string, unknown>) => Promise<unknown>;
}) {
  const [form, setForm] = useState<Record<string, string>>({
    warehouseId: options.warehouses[0]?.id ?? '',
    requestingEmployeeId: options.employees[0]?.id ?? '',
    itemId: options.items[0]?.id ?? '',
    quantity: '1',
    purpose: '',
  });
  const actions = (status: string) => {
    const map: Record<string, Array<[string, string]>> = {
      DRAFT: [
        ['SUBMIT', t.issues.submit],
        ['CANCEL', t.common.cancel],
      ],
      SUBMITTED: [
        ['APPROVE', t.issues.approve],
        ['REJECT', t.issues.reject],
      ],
      APPROVED: [
        ['ISSUE', t.issues.issue],
        ['CANCEL', t.common.cancel],
      ],
      PARTIALLY_ISSUED: [
        ['ISSUE', t.issues.issue],
        ['ACKNOWLEDGE', t.issues.acknowledge],
      ],
      FULLY_ISSUED: [['ACKNOWLEDGE', t.issues.acknowledge]],
    };
    return map[status] ?? [];
  };
  return (
    <div className="space-y-5">
      <h3 className="text-lg font-semibold text-ink">{t.issues.title}</h3>
      <Table
        headers={[
          t.issues.number,
          t.common.warehouse,
          t.issues.requester,
          t.common.status,
          t.common.actions,
        ]}
        rows={rows.map((row) => [
          text(row.issueNumber),
          text((row.warehouse as Row | undefined)?.code),
          text((row.requestingEmployee as Row | undefined)?.nameEn),
          text(row.status),
          <div key={String(row.id)} className="flex flex-wrap gap-1">
            {actions(String(row.status)).map(([action, actionLabel]) => (
              <button
                key={action}
                type="button"
                className={secondaryButtonClass}
                disabled={busy}
                onClick={() => {
                  const reason = ['REJECT', 'CANCEL'].includes(action)
                    ? (window.prompt(t.common.reason) ?? '')
                    : undefined;
                  if (reason !== undefined || !['REJECT', 'CANCEL'].includes(action))
                    void onAction(String(row.id), { action, reason });
                }}
              >
                {actionLabel}
              </button>
            ))}
          </div>,
        ])}
      />
      {permissions.issueCreate ? (
        <form
          className="grid gap-3 rounded-lg bg-surface p-4 sm:grid-cols-3"
          onSubmit={(event) => {
            event.preventDefault();
            void onCreate({
              warehouseId: form.warehouseId,
              requestingEmployeeId: form.requestingEmployeeId,
              purpose: form.purpose,
              lines: [{ itemId: form.itemId, requestedQuantity: Number(form.quantity) }],
            });
          }}
        >
          <p className="font-medium text-ink sm:col-span-3">{t.issues.create}</p>
          <Field label={t.common.warehouse} required>
            <select
              className={inputClass}
              value={form.warehouseId}
              onChange={(event) => setForm({ ...form, warehouseId: event.target.value })}
            >
              {options.warehouses.map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>
                  {warehouse.code} — {label(warehouse, 'en')}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t.issues.requester} required>
            <select
              className={inputClass}
              value={form.requestingEmployeeId}
              onChange={(event) => setForm({ ...form, requestingEmployeeId: event.target.value })}
            >
              {options.employees.map((employee) => (
                <option key={employee.id} value={employee.id}>
                  {employee.employeeNumber} — {label(employee, 'en')}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t.common.item} required>
            <select
              className={inputClass}
              value={form.itemId}
              onChange={(event) => setForm({ ...form, itemId: event.target.value })}
            >
              {options.items.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.code} — {label(item, 'en')}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t.common.quantity} required>
            <input
              type="number"
              min={1}
              className={inputClass}
              value={form.quantity}
              onChange={(event) => setForm({ ...form, quantity: event.target.value })}
            />
          </Field>
          <Field label={t.issues.purpose}>
            <input
              className={inputClass}
              value={form.purpose}
              onChange={(event) => setForm({ ...form, purpose: event.target.value })}
            />
          </Field>
          <div className="sm:col-span-3">
            <button type="submit" className={buttonClass} disabled={busy}>
              {t.common.create}
            </button>
          </div>
        </form>
      ) : null}
    </div>
  );
}

function TransfersPanel({
  t,
  rows,
  options,
  permissions,
  busy,
  onCreate,
  onAction,
}: {
  t: Labels;
  locale: Locale;
  rows: Row[];
  options: ProcurementOptions;
  permissions: ProcurementPermissions;
  busy: boolean;
  branchId: string;
  onCreate: (body: Record<string, unknown>) => Promise<unknown>;
  onAction: (id: string, action: Record<string, unknown>) => Promise<unknown>;
}) {
  const [form, setForm] = useState<Record<string, string>>({
    fromWarehouseId: options.warehouses[0]?.id ?? '',
    toWarehouseId: options.warehouses[1]?.id ?? options.warehouses[0]?.id ?? '',
    itemId: options.items[0]?.id ?? '',
    quantity: '1',
    reason: '',
  });
  const actions = (status: string) => {
    const map: Record<string, Array<[string, string]>> = {
      DRAFT: [
        ['SUBMIT', t.transfers.submit],
        ['CANCEL', t.common.cancel],
      ],
      PENDING_APPROVAL: [
        ['APPROVE', t.transfers.approve],
        ['REJECT', t.common.cancel],
      ],
      APPROVED: [
        ['DISPATCH', t.transfers.dispatch],
        ['CANCEL', t.common.cancel],
      ],
      DISPATCHED: [['RECEIVE', t.transfers.receive]],
      RECEIVED: [['CLOSE', t.transfers.close]],
    };
    return map[status] ?? [];
  };
  return (
    <div className="space-y-5">
      <h3 className="text-lg font-semibold text-ink">{t.transfers.title}</h3>
      <Table
        headers={[
          t.transfers.number,
          t.transfers.fromWarehouse,
          t.transfers.toWarehouse,
          t.common.status,
          t.common.actions,
        ]}
        rows={rows.map((row) => [
          text(row.transferNumber),
          text((row.fromWarehouse as Row | undefined)?.code),
          text((row.toWarehouse as Row | undefined)?.code),
          text(row.status),
          <div key={String(row.id)} className="flex flex-wrap gap-1">
            {actions(String(row.status)).map(([action, actionLabel]) => (
              <button
                key={action}
                type="button"
                className={secondaryButtonClass}
                disabled={busy}
                onClick={() => {
                  const reason = ['REJECT', 'CANCEL'].includes(action)
                    ? (window.prompt(t.common.reason) ?? '')
                    : undefined;
                  if (reason !== undefined || !['REJECT', 'CANCEL'].includes(action))
                    void onAction(String(row.id), { action, reason });
                }}
              >
                {actionLabel}
              </button>
            ))}
          </div>,
        ])}
      />
      {permissions.transferManage ? (
        <form
          className="grid gap-3 rounded-lg bg-surface p-4 sm:grid-cols-3"
          onSubmit={(event) => {
            event.preventDefault();
            void onCreate({
              fromWarehouseId: form.fromWarehouseId,
              toWarehouseId: form.toWarehouseId,
              reason: form.reason,
              lines: [{ itemId: form.itemId, quantity: Number(form.quantity) }],
            });
          }}
        >
          <p className="font-medium text-ink sm:col-span-3">{t.transfers.create}</p>
          <Field label={t.transfers.fromWarehouse} required>
            <select
              className={inputClass}
              value={form.fromWarehouseId}
              onChange={(event) => setForm({ ...form, fromWarehouseId: event.target.value })}
            >
              {options.warehouses.map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>
                  {warehouse.code} — {label(warehouse, 'en')}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t.transfers.toWarehouse} required>
            <select
              className={inputClass}
              value={form.toWarehouseId}
              onChange={(event) => setForm({ ...form, toWarehouseId: event.target.value })}
            >
              {options.warehouses.map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>
                  {warehouse.code} — {label(warehouse, 'en')}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t.common.item} required>
            <select
              className={inputClass}
              value={form.itemId}
              onChange={(event) => setForm({ ...form, itemId: event.target.value })}
            >
              {options.items.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.code} — {label(item, 'en')}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t.common.quantity} required>
            <input
              type="number"
              min={1}
              className={inputClass}
              value={form.quantity}
              onChange={(event) => setForm({ ...form, quantity: event.target.value })}
            />
          </Field>
          <Field label={t.common.reason}>
            <input
              className={inputClass}
              value={form.reason}
              onChange={(event) => setForm({ ...form, reason: event.target.value })}
            />
          </Field>
          <div className="sm:col-span-3">
            <button type="submit" className={buttonClass} disabled={busy}>
              {t.common.create}
            </button>
          </div>
        </form>
      ) : null}
    </div>
  );
}

function AdjustmentsPanel({
  t,
  rows,
  options,
  permissions,
  busy,
  onCreate,
  onAction,
}: {
  t: Labels;
  locale: Locale;
  rows: Row[];
  options: ProcurementOptions;
  permissions: ProcurementPermissions;
  busy: boolean;
  branchId: string;
  onCreate: (body: Record<string, unknown>) => Promise<unknown>;
  onAction: (id: string, action: Record<string, unknown>) => Promise<unknown>;
}) {
  const [form, setForm] = useState<Record<string, string>>({
    warehouseId: options.warehouses[0]?.id ?? '',
    adjustmentType: 'INCREASE',
    reason: '',
    itemId: options.items[0]?.id ?? '',
    quantity: '1',
    unitCost: '0',
  });
  const actions = (status: string) => {
    const map: Record<string, Array<[string, string]>> = {
      DRAFT: [
        ['APPROVE', t.adjustments.approve],
        ['CANCEL', t.adjustments.cancel],
      ],
      APPROVED: [
        ['POST', t.adjustments.post],
        ['CANCEL', t.adjustments.cancel],
      ],
    };
    return map[status] ?? [];
  };
  return (
    <div className="space-y-5">
      <h3 className="text-lg font-semibold text-ink">{t.adjustments.title}</h3>
      <Table
        headers={[
          t.adjustments.number,
          t.common.warehouse,
          t.adjustments.type,
          t.common.reason,
          t.common.status,
          t.common.actions,
        ]}
        rows={rows.map((row) => [
          text(row.adjustmentNumber),
          text((row.warehouse as Row | undefined)?.code),
          text(row.adjustmentType),
          text(row.reason),
          text(row.status),
          <div key={String(row.id)} className="flex flex-wrap gap-1">
            {actions(String(row.status)).map(([action, actionLabel]) => (
              <button
                key={action}
                type="button"
                className={secondaryButtonClass}
                disabled={busy}
                onClick={() => void onAction(String(row.id), { action })}
              >
                {actionLabel}
              </button>
            ))}
          </div>,
        ])}
      />
      {permissions.adjustmentManage ? (
        <form
          className="grid gap-3 rounded-lg bg-surface p-4 sm:grid-cols-3"
          onSubmit={(event) => {
            event.preventDefault();
            void onCreate({
              warehouseId: form.warehouseId,
              adjustmentType: form.adjustmentType,
              reason: form.reason,
              lines: [
                {
                  itemId: form.itemId,
                  quantity: Number(form.quantity),
                  unitCost: form.unitCost || null,
                },
              ],
            });
          }}
        >
          <p className="font-medium text-ink sm:col-span-3">{t.adjustments.create}</p>
          <Field label={t.common.warehouse} required>
            <select
              className={inputClass}
              value={form.warehouseId}
              onChange={(event) => setForm({ ...form, warehouseId: event.target.value })}
            >
              {options.warehouses.map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>
                  {warehouse.code} — {label(warehouse, 'en')}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t.adjustments.type} required>
            <select
              className={inputClass}
              value={form.adjustmentType}
              onChange={(event) => setForm({ ...form, adjustmentType: event.target.value })}
            >
              {['INCREASE', 'DECREASE', 'WRITE_OFF', 'DISPOSAL', 'RETURN', 'SUPPLIER_RETURN'].map(
                (type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ),
              )}
            </select>
          </Field>
          <Field label={t.common.reason} required>
            <input
              className={inputClass}
              value={form.reason}
              onChange={(event) => setForm({ ...form, reason: event.target.value })}
            />
          </Field>
          <Field label={t.common.item} required>
            <select
              className={inputClass}
              value={form.itemId}
              onChange={(event) => setForm({ ...form, itemId: event.target.value })}
            >
              {options.items.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.code} — {label(item, 'en')}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t.common.quantity} required>
            <input
              type="number"
              min={1}
              className={inputClass}
              value={form.quantity}
              onChange={(event) => setForm({ ...form, quantity: event.target.value })}
            />
          </Field>
          <Field label={t.common.unitCost}>
            <input
              className={inputClass}
              value={form.unitCost}
              onChange={(event) => setForm({ ...form, unitCost: event.target.value })}
            />
          </Field>
          <div className="sm:col-span-3">
            <button type="submit" className={buttonClass} disabled={busy}>
              {t.common.create}
            </button>
          </div>
        </form>
      ) : null}
    </div>
  );
}

function StockCountsPanel({
  t,
  rows,
  options,
  permissions,
  busy,
  onCreate,
  onAction,
}: {
  t: Labels;
  locale: Locale;
  rows: Row[];
  options: ProcurementOptions;
  permissions: ProcurementPermissions;
  busy: boolean;
  branchId: string;
  onCreate: (body: Record<string, unknown>) => Promise<unknown>;
  onAction: (id: string, action: Record<string, unknown>) => Promise<unknown>;
}) {
  const [form, setForm] = useState<Record<string, string>>({
    warehouseId: options.warehouses[0]?.id ?? '',
    countDate: new Date().toISOString().slice(0, 10),
    itemId: options.items[0]?.id ?? '',
  });
  const actions = (status: string) => {
    const map: Record<string, Array<[string, string]>> = {
      DRAFT: [
        ['SUBMIT', t.stockCounts.submit],
        ['CANCEL', t.stockCounts.cancel],
      ],
      IN_PROGRESS: [
        ['SUBMIT', t.stockCounts.submit],
        ['CANCEL', t.stockCounts.cancel],
      ],
      PENDING_REVIEW: [
        ['APPROVE', t.stockCounts.approve],
        ['CANCEL', t.stockCounts.cancel],
      ],
      APPROVED: [['POST', t.stockCounts.post]],
    };
    return map[status] ?? [];
  };
  return (
    <div className="space-y-5">
      <h3 className="text-lg font-semibold text-ink">{t.stockCounts.title}</h3>
      <Table
        headers={[
          t.stockCounts.number,
          t.common.warehouse,
          t.stockCounts.countDate,
          t.common.status,
          t.common.actions,
        ]}
        rows={rows.map((row) => [
          text(row.countNumber),
          text((row.warehouse as Row | undefined)?.code),
          date(row.countDate),
          text(row.status),
          <div key={String(row.id)} className="flex flex-wrap gap-1">
            {actions(String(row.status)).map(([action, actionLabel]) => (
              <button
                key={action}
                type="button"
                className={secondaryButtonClass}
                disabled={busy}
                onClick={() => void onAction(String(row.id), { action })}
              >
                {actionLabel}
              </button>
            ))}
          </div>,
        ])}
      />
      {permissions.stocktakeManage ? (
        <form
          className="grid gap-3 rounded-lg bg-surface p-4 sm:grid-cols-3"
          onSubmit={(event) => {
            event.preventDefault();
            void onCreate({
              warehouseId: form.warehouseId,
              countDate: form.countDate,
              itemIds: [form.itemId],
            });
          }}
        >
          <p className="font-medium text-ink sm:col-span-3">{t.stockCounts.create}</p>
          <Field label={t.common.warehouse} required>
            <select
              className={inputClass}
              value={form.warehouseId}
              onChange={(event) => setForm({ ...form, warehouseId: event.target.value })}
            >
              {options.warehouses.map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>
                  {warehouse.code} — {label(warehouse, 'en')}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t.stockCounts.countDate} required>
            <input
              type="date"
              className={inputClass}
              value={form.countDate}
              onChange={(event) => setForm({ ...form, countDate: event.target.value })}
            />
          </Field>
          <Field label={t.common.item} required>
            <select
              className={inputClass}
              value={form.itemId}
              onChange={(event) => setForm({ ...form, itemId: event.target.value })}
            >
              {options.items.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.code} — {label(item, 'en')}
                </option>
              ))}
            </select>
          </Field>
          <div className="sm:col-span-3">
            <button type="submit" className={buttonClass} disabled={busy}>
              {t.common.create}
            </button>
          </div>
        </form>
      ) : null}
    </div>
  );
}

function AssetsPanel({
  t,
  rows,
  options,
  permissions,
  busy,
  onCreate,
  onCategory,
  onAssign,
  onMaintenance,
  onDispose,
}: {
  t: Labels;
  locale: Locale;
  rows: Row[];
  options: ProcurementOptions;
  permissions: ProcurementPermissions;
  busy: boolean;
  branchId: string;
  onCreate: (body: Record<string, unknown>) => Promise<unknown>;
  onCategory: (body: Record<string, unknown>) => Promise<unknown>;
  onAssign: (id: string, body: Record<string, unknown>) => Promise<unknown>;
  onMaintenance: (id: string, body: Record<string, unknown>) => Promise<unknown>;
  onDispose: (id: string, body: Record<string, unknown>) => Promise<unknown>;
}) {
  const [form, setForm] = useState<Record<string, string>>({
    nameEn: '',
    nameAr: '',
    categoryId: options.assetCategories[0]?.id ?? '',
    acquisitionDate: new Date().toISOString().slice(0, 10),
    acquisitionCost: '0',
    custodianEmployeeId: '',
    location: '',
  });
  const [category, setCategory] = useState({ code: '', nameEn: '', nameAr: '' });
  return (
    <div className="space-y-5">
      <h3 className="text-lg font-semibold text-ink">{t.assets.title}</h3>
      <Table
        headers={[
          t.assets.number,
          t.common.nameEn,
          t.assets.category,
          t.assets.custodian,
          t.assets.operationalStatus,
          t.common.actions,
        ]}
        rows={rows.map((row) => [
          text(row.assetNumber),
          text(row.nameEn),
          text((row.category as Row | undefined)?.nameEn),
          text((row.custodianEmployee as Row | undefined)?.nameEn),
          text(row.operationalStatus),
          <div key={String(row.id)} className="flex flex-wrap gap-1">
            {permissions.assetsAssign ? (
              <button
                type="button"
                className={secondaryButtonClass}
                disabled={busy}
                onClick={() => {
                  const employeeId =
                    window.prompt(t.assets.assign, options.employees[0]?.id ?? '') ?? '';
                  if (employeeId)
                    void onAssign(String(row.id), {
                      assignmentType: 'ASSIGN',
                      newCustodianId: employeeId,
                      effectiveDate: new Date().toISOString(),
                      reason: 'Custody assignment',
                    });
                }}
              >
                {t.assets.assign}
              </button>
            ) : null}
            {permissions.assetsMaintain ? (
              <button
                type="button"
                className={secondaryButtonClass}
                disabled={busy}
                onClick={() =>
                  void onMaintenance(String(row.id), {
                    maintenanceType: 'PREVENTIVE',
                    requestDate: new Date().toISOString(),
                  })
                }
              >
                {t.assets.maintenance}
              </button>
            ) : null}
            {permissions.assetsDispose ? (
              <button
                type="button"
                className={secondaryButtonClass}
                disabled={busy}
                onClick={() => {
                  const reason = window.prompt(t.common.reason) ?? '';
                  if (reason)
                    void onDispose(String(row.id), {
                      reason,
                      disposalDate: new Date().toISOString(),
                      disposalMethod: 'SCRAP',
                    });
                }}
              >
                {t.assets.dispose}
              </button>
            ) : null}
          </div>,
        ])}
      />
      {permissions.assetsManage ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <form
            className="grid gap-2 rounded-lg bg-surface p-4"
            onSubmit={(event) => {
              event.preventDefault();
              void onCreate({ ...form, custodianEmployeeId: form.custodianEmployeeId || null });
            }}
          >
            <p className="font-medium text-ink">{t.assets.create}</p>
            <input
              className={inputClass}
              placeholder={t.common.nameEn}
              value={form.nameEn}
              onChange={(event) => setForm({ ...form, nameEn: event.target.value })}
            />
            <input
              className={inputClass}
              placeholder={t.common.nameAr}
              value={form.nameAr}
              onChange={(event) => setForm({ ...form, nameAr: event.target.value })}
            />
            <select
              className={inputClass}
              value={form.categoryId}
              onChange={(event) => setForm({ ...form, categoryId: event.target.value })}
            >
              {options.assetCategories.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.code} — {label(item, 'en')}
                </option>
              ))}
            </select>
            <input
              type="date"
              className={inputClass}
              value={form.acquisitionDate}
              onChange={(event) => setForm({ ...form, acquisitionDate: event.target.value })}
            />
            <input
              className={inputClass}
              placeholder={t.assets.acquisitionCost}
              value={form.acquisitionCost}
              onChange={(event) => setForm({ ...form, acquisitionCost: event.target.value })}
            />
            <input
              className={inputClass}
              placeholder={t.assets.location}
              value={form.location}
              onChange={(event) => setForm({ ...form, location: event.target.value })}
            />
            <button type="submit" className={buttonClass} disabled={busy}>
              {t.common.create}
            </button>
          </form>
          <form
            className="grid gap-2 rounded-lg border border-ink/10 p-4"
            onSubmit={(event) => {
              event.preventDefault();
              void onCategory(category).then(() =>
                setCategory({ code: '', nameEn: '', nameAr: '' }),
              );
            }}
          >
            <p className="font-medium text-ink">{t.assets.createCategory}</p>
            <input
              className={inputClass}
              placeholder={t.common.code}
              value={category.code}
              onChange={(event) =>
                setCategory({ ...category, code: event.target.value.toUpperCase() })
              }
            />
            <input
              className={inputClass}
              placeholder={t.common.nameEn}
              value={category.nameEn}
              onChange={(event) => setCategory({ ...category, nameEn: event.target.value })}
            />
            <input
              className={inputClass}
              placeholder={t.common.nameAr}
              value={category.nameAr}
              onChange={(event) => setCategory({ ...category, nameAr: event.target.value })}
            />
            <button type="submit" className={secondaryButtonClass} disabled={busy}>
              {t.common.add}
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}

function ReportsPanel({
  t,
  rows,
  data,
  permissions,
  onRun,
}: {
  t: Labels;
  locale: Locale;
  rows: Row[];
  data: Record<string, unknown>;
  permissions: ProcurementPermissions;
  branchId: string;
  onRun: (report: string) => Promise<unknown>;
}) {
  const [report, setReport] = useState('STOCK_BALANCE');
  const headers = useMemo(
    () => [...new Set(rows.flatMap((row) => Object.keys(row)))].slice(0, 12),
    [rows],
  );
  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold text-ink">{t.reports.title}</h3>
      <div className="flex flex-wrap items-end gap-3">
        <Field label={t.reports.report}>
          <select
            className={inputClass}
            value={report}
            onChange={(event) => setReport(event.target.value)}
          >
            {[
              'STOCK_BALANCE',
              'LOW_STOCK',
              'STOCK_MOVEMENTS',
              'STOCK_VALUATION',
              'PROCUREMENT_SUMMARY',
              'SUPPLIER_PERFORMANCE',
              'REQUISITION_STATUS',
              'PURCHASE_ORDER_STATUS',
              'STOCK_ISSUES',
              'STOCK_TRANSFERS',
              'STOCK_ADJUSTMENTS',
              'ASSET_REGISTER',
              'ASSET_MAINTENANCE_DUE',
              'ASSET_DISPOSALS',
            ].map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </Field>
        <button type="button" className={buttonClass} onClick={() => void onRun(report)}>
          {t.reports.run}
        </button>
        {permissions.reportExport || permissions.assetReportExport ? (
          <a
            className={secondaryButtonClass}
            href={`${BASE}/reports?report=${report}&format=csv`}
            target="_blank"
            rel="noreferrer"
          >
            {t.reports.export}
          </a>
        ) : null}
      </div>
      {data.summary ? (
        <p className="text-sm text-ink/60">
          {t.reports.summary}: {JSON.stringify(data.summary)}
        </p>
      ) : null}
      <Table
        headers={headers}
        rows={rows.map((row) => headers.map((header) => text(row[header])))}
      />
    </div>
  );
}
