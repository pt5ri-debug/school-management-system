import { ProcurementPage } from '../procurement-page';

export const dynamic = 'force-dynamic';

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  return <ProcurementPage params={params} initialTab="purchaseOrders" />;
}
