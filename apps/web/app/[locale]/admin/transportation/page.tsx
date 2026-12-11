import { hasPermission } from '@/lib/security/authorization';
import { TRANSPORTATION_PERMISSIONS } from '@/lib/transportation/constants';
import { requireTransportationPage } from '@/lib/transportation/page-auth';
import { getTransportationPageOptions } from '@/lib/transportation/page-options';
import { getTransportationDashboard } from '@/lib/transportation/settings';
import { TransportationAdminShell } from '@/components/transportation/transportation-admin-shell';

export const dynamic = 'force-dynamic';

const TRANSPORTATION_TABS = [
  'dashboard',
  'settings',
  'fleet',
  'staff',
  'routes',
  'subscriptions',
  'trips',
  'incidents',
  'fees',
  'reports',
] as const;

export default async function TransportationAdminPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const auth = await requireTransportationPage(params, [
    TRANSPORTATION_PERMISSIONS.dashboardView,
    TRANSPORTATION_PERMISSIONS.vehiclesView,
    TRANSPORTATION_PERMISSIONS.staffView,
    TRANSPORTATION_PERMISSIONS.routesView,
    TRANSPORTATION_PERMISSIONS.subscriptionsView,
    TRANSPORTATION_PERMISSIONS.tripsView,
    TRANSPORTATION_PERMISSIONS.incidentsView,
    TRANSPORTATION_PERMISSIONS.maintenanceView,
    TRANSPORTATION_PERMISSIONS.reportsView,
    TRANSPORTATION_PERMISSIONS.settingsManage,
    TRANSPORTATION_PERMISSIONS.financeManage,
  ]);
  if (!auth.allowed) {
    return (
      <p className="p-6 text-sm text-rose-700">
        {auth.dictionary.admin.transportation.errors.forbidden}
      </p>
    );
  }
  const { locale, context, dictionary, csrfToken } = auth;
  const query = await searchParams;
  const requestedTab = typeof query.tab === 'string' ? query.tab : 'dashboard';
  const initialTab = (TRANSPORTATION_TABS as readonly string[]).includes(requestedTab)
    ? requestedTab
    : 'dashboard';
  const dashboardView = hasPermission(context, TRANSPORTATION_PERMISSIONS.dashboardView);
  const [options, dashboard] = await Promise.all([
    getTransportationPageOptions(context),
    dashboardView
      ? getTransportationDashboard(context)
      : Promise.resolve({
          settings: 0,
          vehicles: {} as Record<string, number>,
          activeRoutes: 0,
          activeSubscriptions: 0,
          todaysTrips: 0,
          unresolvedTrips: 0,
          openIncidents: 0,
          pendingCharges: 0,
        }),
  ]);
  return (
    <TransportationAdminShell
      locale={locale}
      dictionary={dictionary}
      csrfToken={csrfToken ?? ''}
      options={options}
      dashboard={dashboard}
      initialTab={initialTab}
      permissions={{
        dashboardView,
        settingsManage: hasPermission(context, TRANSPORTATION_PERMISSIONS.settingsManage),
        vehiclesView: hasPermission(context, TRANSPORTATION_PERMISSIONS.vehiclesView),
        vehiclesManage: hasPermission(context, TRANSPORTATION_PERMISSIONS.vehiclesManage),
        staffView: hasPermission(context, TRANSPORTATION_PERMISSIONS.staffView),
        staffManage: hasPermission(context, TRANSPORTATION_PERMISSIONS.staffManage),
        routesView: hasPermission(context, TRANSPORTATION_PERMISSIONS.routesView),
        routesManage: hasPermission(context, TRANSPORTATION_PERMISSIONS.routesManage),
        subscriptionsView: hasPermission(context, TRANSPORTATION_PERMISSIONS.subscriptionsView),
        subscriptionsManage: hasPermission(context, TRANSPORTATION_PERMISSIONS.subscriptionsManage),
        subscriptionsApprove: hasPermission(
          context,
          TRANSPORTATION_PERMISSIONS.subscriptionsApprove,
        ),
        tripsView: hasPermission(context, TRANSPORTATION_PERMISSIONS.tripsView),
        tripsManage: hasPermission(context, TRANSPORTATION_PERMISSIONS.tripsManage),
        movementsRecord: hasPermission(context, TRANSPORTATION_PERMISSIONS.movementsRecord),
        incidentsView: hasPermission(context, TRANSPORTATION_PERMISSIONS.incidentsView),
        incidentsManage: hasPermission(context, TRANSPORTATION_PERMISSIONS.incidentsManage),
        incidentsReview: hasPermission(context, TRANSPORTATION_PERMISSIONS.incidentsReview),
        maintenanceView: hasPermission(context, TRANSPORTATION_PERMISSIONS.maintenanceView),
        maintenanceManage: hasPermission(context, TRANSPORTATION_PERMISSIONS.maintenanceManage),
        financeManage: hasPermission(context, TRANSPORTATION_PERMISSIONS.financeManage),
        reportsView: hasPermission(context, TRANSPORTATION_PERMISSIONS.reportsView),
        reportsExport: hasPermission(context, TRANSPORTATION_PERMISSIONS.reportsExport),
      }}
    />
  );
}
