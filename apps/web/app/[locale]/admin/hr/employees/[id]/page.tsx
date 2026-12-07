import { HrPage } from '../../hr-page';

export const dynamic = 'force-dynamic';

export default async function Page({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  return <HrPage params={Promise.resolve({ locale })} initialTab="employees" employeeId={id} />;
}
