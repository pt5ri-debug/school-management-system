import { NextResponse } from 'next/server';
import { saveDocumentTemplate } from '@/lib/student-affairs/settings';
import { documentTemplateSchema } from '@/lib/student-affairs/schemas';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'student-affairs.settings.manage');
    assertCsrf(request, context);
    const input = documentTemplateSchema.parse(await readJson(request));
    return NextResponse.json(
      { template: await saveDocumentTemplate(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
