import { NextResponse } from 'next/server';
import { getLinkedStudentLibrary } from '@/lib/library/visibility';
import { LIBRARY_PERMISSIONS } from '@/lib/library/constants';
import { requireAnyPermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const auth = await requireAnyPermission(request, [
      LIBRARY_PERMISSIONS.portalView,
      LIBRARY_PERMISSIONS.loansView,
    ]);
    const { id } = await context.params;
    return NextResponse.json(
      { library: await getLinkedStudentLibrary(auth, id) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
