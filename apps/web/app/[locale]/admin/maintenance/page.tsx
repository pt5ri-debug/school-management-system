import { FacilitiesPage } from '../facilities/facilities-page';

export const dynamic = 'force-dynamic';

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  return <FacilitiesPage params={params} initialTab="requests" />;
}
