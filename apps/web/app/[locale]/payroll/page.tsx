import { PAYROLL_PERMISSIONS } from '@/lib/payroll/constants';
import { requirePayrollPage } from '@/lib/payroll/page-auth';
import { PayrollPortal } from '@/components/payroll/payroll-portal';

export const dynamic = 'force-dynamic';

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const auth = await requirePayrollPage(params, [PAYROLL_PERMISSIONS.selfView]);
  if (!auth.allowed) {
    return (
      <p className="p-6 text-sm text-rose-700">
        {auth.dictionary.admin.payroll.messages.forbidden}
      </p>
    );
  }
  return <PayrollPortal dictionary={auth.dictionary} />;
}
