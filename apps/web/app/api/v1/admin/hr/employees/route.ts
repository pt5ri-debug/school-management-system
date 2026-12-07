import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { requirePermission } from '@/lib/security/authorization';
import { HR_PERMISSIONS } from '@/lib/hr/constants';
import { hrListQuerySchema } from '@/lib/hr/schemas';
import { createEmployee, listEmployees } from '@/lib/hr/employees';
import { queryObject } from '@/lib/hr/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, HR_PERMISSIONS.employeeView);
    const query = hrListQuerySchema.parse(queryObject(request));
    return NextResponse.json(await listEmployees(context, query), {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, HR_PERMISSIONS.employeeCreate);
    assertCsrf(request, context);
    const { employeeSchema } = await import('@/lib/hr/schemas');
    const input = employeeSchema.parse(await readJson(request));
    return NextResponse.json(
      { employee: await createEmployee(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
