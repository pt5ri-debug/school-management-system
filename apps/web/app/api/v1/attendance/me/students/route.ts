import { NextResponse } from 'next/server';
import { listLinkedStudents } from '@/lib/attendance/visibility';
import { requireAuth } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requireAuth(request);
    return NextResponse.json(
      { students: await listLinkedStudents(context) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
