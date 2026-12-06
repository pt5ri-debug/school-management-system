import { NextResponse } from 'next/server';
import { createRole, listRoles } from '@/lib/security/admin';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { requirePermission } from '@/lib/security/authorization';
import { createRoleSchema } from '@/lib/security/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'security.role.manage');
    return NextResponse.json(
      { roles: await listRoles(context) },
      {
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'security.role.manage');
    assertCsrf(request, context);
    const input = createRoleSchema.parse(await readJson(request));
    const role = await createRole(context, input);
    return NextResponse.json({ role }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return jsonError(error);
  }
}
