import { NextResponse } from 'next/server';
import { buildStudentImportResults } from '@/lib/admissions/import';
import { IMPORT_TEMPLATE_MIME } from '@/lib/admissions/import-template';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ batchId: string }> };

export async function GET(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'student.profile.view');
    const { batchId } = await route.params;
    const report = await buildStudentImportResults(context, batchId);
    return new NextResponse(new Uint8Array(report.buffer), {
      headers: {
        'Content-Type': IMPORT_TEMPLATE_MIME,
        'Content-Disposition': `attachment; filename="${report.fileName}"`,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
