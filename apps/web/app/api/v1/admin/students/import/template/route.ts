import { NextResponse } from 'next/server';
import {
  IMPORT_TEMPLATE_MIME,
  buildStudentRegistrationTemplate,
} from '@/lib/admissions/import-template';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'student.profile.create');
    const url = new URL(request.url);
    const branchId = url.searchParams.get('branchId') ?? undefined;
    const academicYearId = url.searchParams.get('academicYearId') ?? undefined;
    const buffer = await buildStudentRegistrationTemplate(context, { branchId, academicYearId });
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        'Content-Type': IMPORT_TEMPLATE_MIME,
        'Content-Disposition': 'attachment; filename="student-registration-template.xlsx"',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
