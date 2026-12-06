import { NextResponse } from 'next/server';
import { lockUser, unlockUser } from '@/lib/security/admin';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { requirePermission } from '@/lib/security/authorization';
import { lockUserSchema } from '@/lib/security/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'security.user.lock');
    assertCsrf(request, context);
    const { id } = await route.params;
    const input = lockUserSchema.parse(await readJson(request));
    return NextResponse.json(
      { user: await lockUser(context, id, input.reason) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'security.user.lock');
    assertCsrf(request, context);
    const { id } = await route.params;
    return NextResponse.json(
      { user: await unlockUser(context, id) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
