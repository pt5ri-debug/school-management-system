import { NextResponse } from 'next/server';
import { getStudentFinancialAccount } from '@/lib/finance/accounts';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const auth = await requirePermission(request, 'finance.account.view');
    const { id } = await context.params;
    const url = new URL(request.url);
    return NextResponse.json(
      {
        account: await getStudentFinancialAccount(auth, id, {
          academicYearId: url.searchParams.get('academicYearId') ?? undefined,
          branchId: url.searchParams.get('branchId') ?? undefined,
          invoiceStatus: url.searchParams.get('invoiceStatus') ?? undefined,
          transactionType: url.searchParams.get('transactionType') ?? undefined,
        }),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
