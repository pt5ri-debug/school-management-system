import { NextResponse } from 'next/server';
import { getStudentImportBatch } from '@/lib/admissions/import';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ batchId: string }> };

export async function GET(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'student.profile.view');
    const { batchId } = await route.params;
    return NextResponse.json(await getStudentImportBatch(context, batchId), {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    return jsonError(error);
  }
}
