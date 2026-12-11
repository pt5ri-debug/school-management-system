import { FacilitiesPage } from '../facilities-page';

export const dynamic = 'force-dynamic';

const TAB_MAP: Record<string, string> = {
  facilities: 'facilities',
  settings: 'settings',
  requests: 'requests',
  'work-orders': 'workOrders',
  preventive: 'preventive',
  inspections: 'inspections',
  teams: 'teams',
  contractors: 'contractors',
  warranties: 'warranties',
  reports: 'reports',
  components: 'components',
  availability: 'availability',
};

export default async function Page({
  params,
}: {
  params: Promise<{ locale: string; tab: string[] }>;
}) {
  const { tab } = await params;
  return <FacilitiesPage params={params} initialTab={TAB_MAP[tab[0] ?? ''] ?? 'overview'} />;
}
