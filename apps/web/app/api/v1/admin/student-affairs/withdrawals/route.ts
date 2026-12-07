import { NextResponse } from 'next/server';
import { createWithdrawal, listWithdrawals } from '@/lib/student-affairs/withdrawals';
import { affairsListQueryFrom } from '@/lib/student-affairs/http';
import { createWithdrawalSchema } from '@/lib/student-affairs/schemas';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'student-affairs.record.view');
    const page = await listWithdrawals(context, affairsListQueryFrom(request));
    return NextResponse.json(
      { withdrawals: page.items, pagination: page },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'student-affairs.withdrawal.manage');
    assertCsrf(request, context);
    const input = createWithdrawalSchema.parse(await readJson(request));
    return NextResponse.json(
      { withdrawal: await createWithdrawal(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
