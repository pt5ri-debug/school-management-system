import { NextResponse } from 'next/server';
import { issueDocument, listDocuments } from '@/lib/student-affairs/documents';
import { affairsListQueryFrom } from '@/lib/student-affairs/http';
import { issueDocumentSchema } from '@/lib/student-affairs/schemas';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'student-affairs.document.issue');
    const page = await listDocuments(context, affairsListQueryFrom(request));
    return NextResponse.json(
      { documents: page.items, pagination: page },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'student-affairs.document.issue');
    assertCsrf(request, context);
    const input = issueDocumentSchema.parse(await readJson(request));
    return NextResponse.json(
      { document: await issueDocument(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
