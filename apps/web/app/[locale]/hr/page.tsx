import { HR_PERMISSIONS } from '@/lib/hr/constants';
import { requireHrPage } from '@/lib/hr/page-auth';
import { HrPortal } from '@/components/hr/hr-portal';

export const dynamic = 'force-dynamic';

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const auth = await requireHrPage(params, [HR_PERMISSIONS.selfView]);
  if (!auth.allowed) {
    return (
      <p className="p-6 text-sm text-rose-700">{auth.dictionary.admin.hr.messages.forbidden}</p>
    );
  }
  return <HrPortal dictionary={auth.dictionary} />;
}
