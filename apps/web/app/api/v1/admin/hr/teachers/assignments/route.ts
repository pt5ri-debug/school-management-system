import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/security/errors';
import { requirePermission } from '@/lib/security/authorization';
import { HR_PERMISSIONS } from '@/lib/hr/constants';
import { listTeacherAssignments } from '@/lib/hr/teachers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, HR_PERMISSIONS.employeeView);
    const url = new URL(request.url);
    return NextResponse.json(
      {
        assignments: await listTeacherAssignments(context, {
          branchId: url.searchParams.get('branchId') ?? undefined,
          academicYearId: url.searchParams.get('academicYearId') ?? undefined,
        }),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
