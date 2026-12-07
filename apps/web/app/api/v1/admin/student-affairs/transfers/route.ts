import { NextResponse } from 'next/server';
import { createTransfer, listTransfers } from '@/lib/student-affairs/transfers';
import { affairsListQueryFrom } from '@/lib/student-affairs/http';
import { createTransferSchema } from '@/lib/student-affairs/schemas';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'student-affairs.record.view');
    const page = await listTransfers(context, affairsListQueryFrom(request));
    return NextResponse.json(
      { transfers: page.items, pagination: page },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'student-affairs.transfer.manage');
    assertCsrf(request, context);
    const input = createTransferSchema.parse(await readJson(request));
    return NextResponse.json(
      { transfer: await createTransfer(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
