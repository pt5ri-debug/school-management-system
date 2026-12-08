import { FacilitiesPage } from '../../facilities/facilities-page';

export const dynamic = 'force-dynamic';

const TAB_MAP: Record<string, string> = {
  settings: 'settings',
  requests: 'requests',
  'work-orders': 'workOrders',
  preventive: 'preventive',
  inspections: 'inspections',
  teams: 'teams',
  contractors: 'contractors',
  warranties: 'warranties',
  reports: 'reports',
};

export default async function Page({
  params,
}: {
  params: Promise<{ locale: string; tab: string[] }>;
}) {
  const { tab } = await params;
  return <FacilitiesPage params={params} initialTab={TAB_MAP[tab[0] ?? ''] ?? 'requests'} />;
}
