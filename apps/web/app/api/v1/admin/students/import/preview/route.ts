import { NextResponse } from 'next/server';
import { previewStudentImport } from '@/lib/admissions/import';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'student.profile.create');
    assertCsrf(request, context);
    const form = await request.formData();
    const file = form.get('file');
    const branchId = form.get('branchId');
    const academicYearId = form.get('academicYearId');
    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: 'missing_file', message: 'Select an Excel workbook to preview' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    if (typeof branchId !== 'string' || typeof academicYearId !== 'string') {
      return NextResponse.json(
        { error: 'invalid_request', message: 'Branch and academic year are required' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    const preview = await previewStudentImport(context, { file, branchId, academicYearId });
    return NextResponse.json(preview, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return jsonError(error);
  }
}
