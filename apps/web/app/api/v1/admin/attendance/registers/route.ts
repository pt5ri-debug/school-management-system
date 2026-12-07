import { NextResponse } from 'next/server';
import { registerListQueryFrom } from '@/lib/attendance/http';
import { listRegisters, openRegister } from '@/lib/attendance/registers';
import { openRegisterSchema } from '@/lib/attendance/schemas';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'attendance.register.view');
    const page = await listRegisters(context, registerListQueryFrom(request));
    return NextResponse.json(
      { registers: page.items, pagination: page },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'attendance.record.create');
    assertCsrf(request, context);
    const input = openRegisterSchema.parse(await readJson(request));
    return NextResponse.json(
      { register: await openRegister(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
