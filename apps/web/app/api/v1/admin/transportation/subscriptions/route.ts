import { NextResponse } from 'next/server';
import { listSubscriptions, createSubscription } from '@/lib/transportation/subscriptions';
import { subscriptionSchema } from '@/lib/transportation/schemas';
import { TRANSPORTATION_PERMISSIONS } from '@/lib/transportation/constants';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, TRANSPORTATION_PERMISSIONS.subscriptionsView);
    const url = new URL(request.url);
    return NextResponse.json(
      {
        subscriptions: await listSubscriptions(context, {
          branchId: url.searchParams.get('branchId') ?? undefined,
          academicYearId: url.searchParams.get('academicYearId') ?? undefined,
          routeId: url.searchParams.get('routeId') ?? undefined,
          studentId: url.searchParams.get('studentId') ?? undefined,
          status: url.searchParams.get('status') ?? undefined,
          from: url.searchParams.get('from') ?? undefined,
          to: url.searchParams.get('to') ?? undefined,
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
    const context = await requirePermission(
      request,
      TRANSPORTATION_PERMISSIONS.subscriptionsManage,
    );
    assertCsrf(request, context);
    const input = subscriptionSchema.parse(await readJson(request));
    return NextResponse.json(
      { subscription: await createSubscription(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
