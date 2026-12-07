import { NextResponse } from 'next/server';
import { listMakeups, requestMakeup } from '@/lib/exams/workflow';
import { makeupRequestSchema } from '@/lib/exams/schemas';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'exam.makeup.manage');
    const params = new URL(request.url).searchParams;
    return NextResponse.json(
      {
        makeups: await listMakeups(context, {
          branchId: params.get('branchId') ?? undefined,
          status: params.get('status') ?? undefined,
        }),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'exam.makeup.manage');
    assertCsrf(request, context);
    const input = makeupRequestSchema.parse(await readJson(request));
    return NextResponse.json(
      { makeup: await requestMakeup(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
