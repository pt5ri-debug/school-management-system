import { NextResponse } from 'next/server';
import { actOnSubscription } from '@/lib/transportation/subscriptions';
import { subscriptionActionSchema } from '@/lib/transportation/schemas';
import { TRANSPORTATION_PERMISSIONS } from '@/lib/transportation/constants';
import { requireAnyPermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { uuidSchema } from '@sms/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, routeContext: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requireAnyPermission(request, [
      TRANSPORTATION_PERMISSIONS.subscriptionsManage,
      TRANSPORTATION_PERMISSIONS.subscriptionsApprove,
    ]);
    assertCsrf(request, context);
    const { id } = await routeContext.params;
    const input = subscriptionActionSchema.parse(await readJson(request));
    return NextResponse.json(
      { subscription: await actOnSubscription(context, uuidSchema.parse(id), input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
