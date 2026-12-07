import { HrPage } from '../../hr-page';

export const dynamic = 'force-dynamic';

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  return <HrPage params={params} initialTab="employees" createMode />;
}
