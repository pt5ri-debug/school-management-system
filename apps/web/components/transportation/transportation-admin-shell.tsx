'use client';

import { useState } from 'react';
import type { Dictionary } from '@sms/i18n';
import type { TransportationPageOptions } from '@/lib/transportation/page-options';
import { Panel, StatCard } from './transportation-admin';
import { SettingsPanel } from './settings-panel';
import { FleetPanel } from './fleet-panel';
import { StaffPanel } from './staff-panel';
import { RoutesPanel } from './routes-panel';
import { SubscriptionsPanel } from './subscriptions-panel';
import { TripsPanel } from './trips-panel';
import { IncidentsPanel } from './incidents-panel';
import { FeesPanel } from './fees-panel';
import { ReportsPanel } from './reports-panel';

type Tab =
  | 'dashboard'
  | 'settings'
  | 'fleet'
  | 'staff'
  | 'routes'
  | 'subscriptions'
  | 'trips'
  | 'incidents'
  | 'fees'
  | 'reports';

export function TransportationAdminShell({
  locale,
  dictionary,
  csrfToken,
  options,
  dashboard,
  permissions,
}: {
  locale: 'en' | 'ar';
  dictionary: Dictionary;
  csrfToken: string;
  options: TransportationPageOptions;
  dashboard: {
    settings: number;
    vehicles: Record<string, number>;
    activeRoutes: number;
    activeSubscriptions: number;
    todaysTrips: number;
    unresolvedTrips: number;
    openIncidents: number;
    pendingCharges: number;
  };
  permissions: {
    dashboardView: boolean;
    settingsManage: boolean;
    vehiclesView: boolean;
    vehiclesManage: boolean;
    maintenanceView: boolean;
    staffView: boolean;
    staffManage: boolean;
    routesView: boolean;
    routesManage: boolean;
    subscriptionsView: boolean;
    subscriptionsManage: boolean;
    subscriptionsApprove: boolean;
    tripsView: boolean;
    tripsManage: boolean;
    movementsRecord: boolean;
    incidentsView: boolean;
    incidentsManage: boolean;
    incidentsReview: boolean;
    maintenanceManage: boolean;
    financeManage: boolean;
    reportsView: boolean;
    reportsExport: boolean;
  };
}) {
  const t = dictionary.admin.transportation;
  const initialTab: Tab = permissions.dashboardView
    ? 'dashboard'
    : permissions.settingsManage
      ? 'settings'
      : permissions.vehiclesView
        ? 'fleet'
        : permissions.staffView
          ? 'staff'
          : permissions.routesView
            ? 'routes'
            : permissions.subscriptionsView
              ? 'subscriptions'
              : permissions.tripsView
                ? 'trips'
                : permissions.incidentsView
                  ? 'incidents'
                  : permissions.financeManage
                    ? 'fees'
                    : 'reports';
  const [tab, setTab] = useState<Tab>(initialTab);
  const tabs: Array<{ key: Tab; label: string; visible: boolean }> = [
    { key: 'dashboard', label: t.nav.dashboard, visible: permissions.dashboardView },
    { key: 'settings', label: t.nav.settings, visible: permissions.settingsManage },
    {
      key: 'fleet',
      label: t.nav.fleet,
      visible: permissions.vehiclesView || permissions.maintenanceView,
    },
    { key: 'staff', label: t.nav.staff, visible: permissions.staffView },
    { key: 'routes', label: t.nav.routes, visible: permissions.routesView },
    { key: 'subscriptions', label: t.nav.subscriptions, visible: permissions.subscriptionsView },
    { key: 'trips', label: t.nav.trips, visible: permissions.tripsView },
    { key: 'incidents', label: t.nav.incidents, visible: permissions.incidentsView },
    { key: 'fees', label: t.nav.fees, visible: permissions.financeManage },
    { key: 'reports', label: t.nav.reports, visible: permissions.reportsView },
  ];

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold text-slate-900">{t.title}</h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-600">{t.subtitle}</p>
      </div>
      <nav className="flex flex-wrap gap-2 border-b border-slate-200 pb-3" aria-label={t.title}>
        {tabs
          .filter((item) => item.visible)
          .map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`rounded-md px-3 py-2 text-sm font-semibold ${
                tab === item.key
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-300 bg-white text-slate-700'
              }`}
            >
              {item.label}
            </button>
          ))}
      </nav>
      {tab === 'dashboard' && permissions.dashboardView ? (
        <Panel title={t.dashboard.title} subtitle={t.dashboard.subtitle}>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label={t.dashboard.enabledSettings} value={dashboard.settings} />
            <StatCard
              label={t.dashboard.vehicles}
              value={Object.values(dashboard.vehicles).reduce((sum, value) => sum + value, 0)}
            />
            <StatCard label={t.dashboard.activeRoutes} value={dashboard.activeRoutes} />
            <StatCard
              label={t.dashboard.activeSubscriptions}
              value={dashboard.activeSubscriptions}
            />
            <StatCard label={t.dashboard.todaysTrips} value={dashboard.todaysTrips} />
            <StatCard label={t.dashboard.unresolvedTrips} value={dashboard.unresolvedTrips} />
            <StatCard label={t.dashboard.openIncidents} value={dashboard.openIncidents} />
            <StatCard label={t.dashboard.pendingCharges} value={dashboard.pendingCharges} />
          </div>
        </Panel>
      ) : null}
      {tab === 'settings' && permissions.settingsManage ? (
        <SettingsPanel
          locale={locale}
          t={t}
          options={options}
          csrfToken={csrfToken}
          canManage={permissions.settingsManage}
        />
      ) : null}
      {tab === 'fleet' && (permissions.vehiclesView || permissions.maintenanceView) ? (
        <FleetPanel
          locale={locale}
          t={t}
          options={options}
          csrfToken={csrfToken}
          canManage={permissions.vehiclesManage || permissions.maintenanceManage}
        />
      ) : null}
      {tab === 'staff' && permissions.staffView ? (
        <StaffPanel
          locale={locale}
          t={t}
          options={options}
          csrfToken={csrfToken}
          canManage={permissions.staffManage}
        />
      ) : null}
      {tab === 'routes' && permissions.routesView ? (
        <RoutesPanel
          locale={locale}
          t={t}
          options={options}
          csrfToken={csrfToken}
          canManage={permissions.routesManage}
        />
      ) : null}
      {tab === 'subscriptions' && permissions.subscriptionsView ? (
        <SubscriptionsPanel
          locale={locale}
          t={t}
          options={options}
          csrfToken={csrfToken}
          canManage={permissions.subscriptionsManage}
          canApprove={permissions.subscriptionsApprove}
        />
      ) : null}
      {tab === 'trips' && permissions.tripsView ? (
        <TripsPanel
          locale={locale}
          t={t}
          options={options}
          csrfToken={csrfToken}
          canManage={permissions.tripsManage}
          canRecord={permissions.movementsRecord}
        />
      ) : null}
      {tab === 'incidents' && permissions.incidentsView ? (
        <IncidentsPanel
          locale={locale}
          t={t}
          options={options}
          csrfToken={csrfToken}
          canManage={permissions.incidentsManage}
          canReview={permissions.incidentsReview}
        />
      ) : null}
      {tab === 'fees' && permissions.financeManage ? (
        <FeesPanel
          locale={locale}
          t={t}
          options={options}
          csrfToken={csrfToken}
          canManage={permissions.financeManage}
        />
      ) : null}
      {tab === 'reports' && permissions.reportsView ? (
        <ReportsPanel
          locale={locale}
          t={t}
          options={options}
          canExport={permissions.reportsExport}
        />
      ) : null}
    </section>
  );
}
