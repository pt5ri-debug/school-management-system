import { NextResponse } from 'next/server';
import { requestPasswordReset } from '@/lib/security/auth';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin } from '@/lib/security/http';
import { requirePermission } from '@/lib/security/authorization';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'security.user.manage');
    assertCsrf(request, context);
    const { id } = await route.params;
    const result = await requestPasswordReset(context, id);
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return jsonError(error);
  }
}
