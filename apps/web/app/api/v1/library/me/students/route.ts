import { NextResponse } from 'next/server';
import { listLinkedStudentLibrary } from '@/lib/library/visibility';
import { LIBRARY_PERMISSIONS } from '@/lib/library/constants';
import { requireAnyPermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requireAnyPermission(request, [
      LIBRARY_PERMISSIONS.portalView,
      LIBRARY_PERMISSIONS.loansView,
    ]);
    return NextResponse.json(
      { students: await listLinkedStudentLibrary(context) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
