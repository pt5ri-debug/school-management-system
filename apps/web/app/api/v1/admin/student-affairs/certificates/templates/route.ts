import { NextResponse } from 'next/server';
import { listDocumentTemplates } from '@/lib/student-affairs/documents';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'student-affairs.document.issue');
    return NextResponse.json(
      { templates: await listDocumentTemplates(context) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
