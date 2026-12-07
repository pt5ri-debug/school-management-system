import { NextResponse } from 'next/server';
import { finalizeRegister } from '@/lib/attendance/registers';
import { registerActionSchema } from '@/lib/attendance/schemas';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'attendance.register.finalize');
    assertCsrf(request, context);
    const { id } = await route.params;
    const input = registerActionSchema.parse(await readJson(request));
    return NextResponse.json(
      { register: await finalizeRegister(context, id, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
