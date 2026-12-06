import { NextResponse } from 'next/server';
import { findPotentialStudentDuplicates } from '@/lib/admissions/shared';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'student.profile.view');
    const url = new URL(request.url);
    const nameEn = url.searchParams.get('nameEn')?.trim() ?? '';
    const nameAr = url.searchParams.get('nameAr')?.trim() ?? '';
    const dateOfBirthRaw = url.searchParams.get('dateOfBirth');
    if (!nameEn && !nameAr) {
      return NextResponse.json(
        { error: 'invalid_request', message: 'A student name is required' },
        { status: 400 },
      );
    }
    if (!dateOfBirthRaw) {
      return NextResponse.json(
        { error: 'invalid_request', message: 'dateOfBirth is required' },
        { status: 400 },
      );
    }
    const dateOfBirth = new Date(dateOfBirthRaw);
    if (Number.isNaN(dateOfBirth.getTime())) {
      return NextResponse.json(
        { error: 'invalid_request', message: 'dateOfBirth is invalid' },
        { status: 400 },
      );
    }
    return NextResponse.json(
      {
        duplicates: await findPotentialStudentDuplicates(context, { nameEn, nameAr, dateOfBirth }),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
