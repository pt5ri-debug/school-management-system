import { NextResponse } from 'next/server';
import { admissionListQueryFrom } from '@/lib/admissions/http';
import { listStudents } from '@/lib/admissions/people';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'student.profile.view');
    const page = await listStudents(context, admissionListQueryFrom(request));
    return NextResponse.json(
      { students: page.items, pagination: page },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
