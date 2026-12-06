import { NextResponse } from 'next/server';
import { linkGuardianStudent, unlinkGuardianStudent } from '@/lib/security/admin';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { requirePermission } from '@/lib/security/authorization';
import { guardianLinkSchema } from '@/lib/security/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'security.user.profile');
    assertCsrf(request, context);
    const { id } = await route.params;
    const input = guardianLinkSchema.parse(await readJson(request));
    await linkGuardianStudent(context, id, input.studentProfileId, input.relationship);
    return NextResponse.json(
      { ok: true },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'security.user.profile');
    assertCsrf(request, context);
    const { id } = await route.params;
    const input = guardianLinkSchema.parse(await readJson(request));
    await unlinkGuardianStudent(context, id, input.studentProfileId);
    return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return jsonError(error);
  }
}
