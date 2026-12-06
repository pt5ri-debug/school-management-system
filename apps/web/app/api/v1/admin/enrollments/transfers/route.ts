import { NextResponse } from 'next/server';
import { admissionListQueryFrom } from '@/lib/admissions/http';
import { listTransfers } from '@/lib/admissions/enrollments';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'enrollment.view');
    const page = await listTransfers(context, admissionListQueryFrom(request));
    return NextResponse.json(
      { transfers: page.items, pagination: page },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
