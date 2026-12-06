import { NextResponse } from 'next/server';
import { copyRole } from '@/lib/security/admin';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { requirePermission } from '@/lib/security/authorization';
import { copyRoleSchema } from '@/lib/security/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'security.role.copy');
    assertCsrf(request, context);
    const { id } = await route.params;
    const input = copyRoleSchema.parse(await readJson(request));
    const role = await copyRole(context, id, input);
    return NextResponse.json({ role }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return jsonError(error);
  }
}
