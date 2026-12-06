import { NextResponse } from 'next/server';
import { getUserActivity } from '@/lib/security/admin';
import { jsonError } from '@/lib/security/errors';
import { requirePermission } from '@/lib/security/authorization';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'security.audit.view');
    const { id } = await route.params;
    return NextResponse.json(
      { events: await getUserActivity(context, id) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
